const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");
const { time, loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

describe("PforkDex - Adversarial Security Tests", function () {
  async function deployDexFixture() {
    const [owner, feeAccount, attacker, victim, user1, user2] = await ethers.getSigners();

    const MockERC20 = await ethers.getContractFactory("MockPforkToken");
    const pforkToken = await MockERC20.deploy("PFORK Token", "PFORK");
    await pforkToken.waitForDeployment();

    const gasToken = await MockERC20.deploy("GAS Token", "GAS");
    await gasToken.waitForDeployment();

    const initialFeeBps = 30;
    
    const PforkDex = await ethers.getContractFactory("PforkDex");
    const dex = await upgrades.deployProxy(
      PforkDex,
      [feeAccount.address, initialFeeBps, await pforkToken.getAddress()],
      { initializer: "initialize", kind: "uups" }
    );
    await dex.waitForDeployment();

    await dex.connect(owner).setVerifiedToken(await pforkToken.getAddress(), true);
    await dex.connect(owner).setVerifiedToken(await gasToken.getAddress(), true);

    await pforkToken.mint(attacker.address, ethers.parseEther("100000"));
    await pforkToken.mint(victim.address, ethers.parseEther("100000"));
    await pforkToken.mint(user1.address, ethers.parseEther("100000"));
    await pforkToken.mint(user2.address, ethers.parseEther("100000"));

    await gasToken.mint(attacker.address, ethers.parseEther("100000"));
    await gasToken.mint(victim.address, ethers.parseEther("100000"));
    await gasToken.mint(user1.address, ethers.parseEther("100000"));

    return { dex, pforkToken, gasToken, owner, feeAccount, attacker, victim, user1, user2, initialFeeBps };
  }

  describe("Malicious ERC20 Token Tests", function () {
    it("Should reject tokens that return false on transfer", async function () {
      const { dex, owner, attacker } = await loadFixture(deployDexFixture);
      
      const MaliciousToken = await ethers.getContractFactory("MaliciousToken");
      const maliciousToken = await MaliciousToken.deploy("Evil", "EVIL");
      await maliciousToken.waitForDeployment();
      
      await dex.connect(owner).setVerifiedToken(await maliciousToken.getAddress(), true);
      
      const amount = ethers.parseEther("100");
      await maliciousToken.connect(attacker).approve(await dex.getAddress(), amount);
      
      const balanceBefore = await dex.tokens(await maliciousToken.getAddress(), attacker.address);
      
      await expect(
        dex.connect(attacker).depositToken(await maliciousToken.getAddress(), amount)
      ).to.be.reverted;
      
      const balanceAfter = await dex.tokens(await maliciousToken.getAddress(), attacker.address);
      expect(balanceAfter).to.equal(balanceBefore);
    });

    it("Should reject fee-on-transfer tokens", async function () {
      const { dex, owner, attacker } = await loadFixture(deployDexFixture);
      
      const FeeToken = await ethers.getContractFactory("FeeOnTransferToken");
      const feeToken = await FeeToken.deploy("Fee Token", "FEE", 100);
      await feeToken.waitForDeployment();
      
      await dex.connect(owner).verifyToken(await feeToken.getAddress(), true);
      
      const depositAmount = ethers.parseEther("100");
      await feeToken.connect(attacker).approve(await dex.getAddress(), depositAmount);
      
      await expect(
        dex.connect(attacker).depositToken(await feeToken.getAddress(), depositAmount)
      ).to.be.revertedWith("Fee-on-transfer tokens not supported");
    });

    it("Should allow standard ERC20 deposits after fee-on-transfer guard", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      const depositAmount = ethers.parseEther("50");
      await pforkToken.connect(user1).approve(await dex.getAddress(), depositAmount);
      
      await expect(
        dex.connect(user1).depositToken(await pforkToken.getAddress(), depositAmount)
      ).to.not.be.reverted;
      
      const balance = await dex.tokens(await pforkToken.getAddress(), user1.address);
      expect(balance).to.equal(depositAmount);
    });

    it("Should reject tokens that revert on transfer", async function () {
      const { dex, owner, attacker } = await loadFixture(deployDexFixture);
      
      const RevertToken = await ethers.getContractFactory("RevertToken");
      const revertToken = await RevertToken.deploy("Revert", "REV");
      await revertToken.waitForDeployment();
      
      await dex.connect(owner).setVerifiedToken(await revertToken.getAddress(), true);
      
      const amount = ethers.parseEther("100");
      await revertToken.connect(attacker).approve(await dex.getAddress(), amount);
      
      await expect(
        dex.connect(attacker).depositToken(await revertToken.getAddress(), amount)
      ).to.be.revertedWith("Transfer always reverts");
    });
  });

  describe("Order Book Griefing Attacks", function () {
    it("Should handle spam orders efficiently with acceptable gas costs", async function () {
      const { dex, pforkToken, attacker } = await loadFixture(deployDexFixture);
      
      const depositAmount = ethers.parseEther("1000");
      await pforkToken.connect(attacker).approve(await dex.getAddress(), depositAmount);
      await dex.connect(attacker).depositToken(await pforkToken.getAddress(), depositAmount);
      
      const gasUsed = [];
      const orderCount = 10;
      
      for (let i = 0; i < orderCount; i++) {
        const tx = await dex.connect(attacker).makeOrder(
          ethers.ZeroAddress,
          ethers.parseEther("0.001"),
          await pforkToken.getAddress(),
          ethers.parseEther("1"),
          0,
          ethers.ZeroAddress
        );
        const receipt = await tx.wait();
        gasUsed.push(receipt.gasUsed);
      }
      
      const avgGas = gasUsed.reduce((a, b) => a + b, 0n) / BigInt(gasUsed.length);
      expect(avgGas).to.be.lessThan(200000n);
      
      const finalOrderCount = await dex.orderCount();
      expect(finalOrderCount).to.equal(orderCount);
    });

    it("Should prevent filling expired orders", async function () {
      const { dex, pforkToken, attacker, user1 } = await loadFixture(deployDexFixture);
      
      const depositAmount = ethers.parseEther("100");
      await pforkToken.connect(attacker).approve(await dex.getAddress(), depositAmount);
      await dex.connect(attacker).depositToken(await pforkToken.getAddress(), depositAmount);
      
      const expiry = (await time.latest()) + 10;
      
      await dex.connect(attacker).makeOrder(
        ethers.ZeroAddress,
        ethers.parseEther("0.4"),
        await pforkToken.getAddress(),
        ethers.parseEther("100"),
        expiry,
        ethers.ZeroAddress
      );
      
      await time.increase(11);
      
      const balanceBefore = await dex.tokens(await pforkToken.getAddress(), attacker.address);
      
      await expect(
        dex.connect(user1).fillOrder(1, ethers.parseEther("0.4"), { value: ethers.parseEther("0.4") })
      ).to.be.revertedWith("Order expired");
      
      const balanceAfter = await dex.tokens(await pforkToken.getAddress(), attacker.address);
      expect(balanceAfter).to.equal(balanceBefore);
    });

    it("Should handle dust orders without overflow", async function () {
      const { dex, pforkToken, attacker, user1 } = await loadFixture(deployDexFixture);
      
      const depositAmount = ethers.parseEther("1");
      await pforkToken.connect(attacker).approve(await dex.getAddress(), depositAmount);
      await dex.connect(attacker).depositToken(await pforkToken.getAddress(), depositAmount);
      
      const dustGiveAmount = 1000n;
      const dustGetAmount = 1000n;
      
      await expect(
        dex.connect(attacker).makeOrder(
          ethers.ZeroAddress,
          dustGiveAmount,
          await pforkToken.getAddress(),
          dustGetAmount,
          0,
          ethers.ZeroAddress
        )
      ).to.not.be.reverted;
      
      const order = await dex.orders(1);
      expect(order.giveAmount).to.equal(dustGiveAmount);
      expect(order.getAmount).to.equal(dustGetAmount);
    });
  });

  describe("Front-Running Protection", function () {
    it("Should allow anyone to fill public orders (front-running possible)", async function () {
      const { dex, pforkToken, gasToken, victim, attacker } = await loadFixture(deployDexFixture);
      
      await pforkToken.connect(victim).approve(await dex.getAddress(), ethers.parseEther("100"));
      await dex.connect(victim).depositToken(await pforkToken.getAddress(), ethers.parseEther("100"));
      
      await dex.connect(victim).makeOrder(
        ethers.ZeroAddress,
        ethers.parseEther("0.3"),
        await pforkToken.getAddress(),
        ethers.parseEther("100"),
        0,
        ethers.ZeroAddress
      );
      
      const fillAmount = ethers.parseEther("0.3");
      const attackerBalanceBefore = await dex.tokens(await pforkToken.getAddress(), attacker.address);
      
      await dex.connect(attacker).fillOrder(1, fillAmount, { value: fillAmount });
      
      const attackerBalanceAfter = await dex.tokens(await pforkToken.getAddress(), attacker.address);
      const fee = (ethers.parseEther("100") * 30n) / 10000n;
      const expectedReceived = ethers.parseEther("100") - fee;
      
      expect(attackerBalanceAfter - attackerBalanceBefore).to.equal(expectedReceived);
    });

    it("Should enforce private order restrictions", async function () {
      const { dex, pforkToken, victim, attacker, user1 } = await loadFixture(deployDexFixture);
      
      await pforkToken.connect(victim).approve(await dex.getAddress(), ethers.parseEther("100"));
      await dex.connect(victim).depositToken(await pforkToken.getAddress(), ethers.parseEther("100"));
      
      await dex.connect(victim).makeOrder(
        ethers.ZeroAddress,
        ethers.parseEther("0.3"),
        await pforkToken.getAddress(),
        ethers.parseEther("100"),
        0,
        user1.address
      );
      
      await expect(
        dex.connect(attacker).fillOrder(1, ethers.parseEther("0.3"), { value: ethers.parseEther("0.3") })
      ).to.be.revertedWith("Not allowed taker");
      
      await expect(
        dex.connect(user1).fillOrder(1, ethers.parseEther("0.3"), { value: ethers.parseEther("0.3") })
      ).to.not.be.reverted;
    });
  });

  describe("Upgrade Security", function () {
    it("Should reject upgrade from non-owner", async function () {
      const { dex, attacker } = await loadFixture(deployDexFixture);
      
      const PforkDexV2 = await ethers.getContractFactory("PforkDex", attacker);
      
      await expect(
        upgrades.upgradeProxy(await dex.getAddress(), PforkDexV2)
      ).to.be.reverted;
    });

    it("Should preserve all state after failed upgrade attempt", async function () {
      const { dex, pforkToken, user1, feeAccount } = await loadFixture(deployDexFixture);
      
      const depositAmount = ethers.parseEther("100");
      await pforkToken.connect(user1).approve(await dex.getAddress(), depositAmount);
      await dex.connect(user1).depositToken(await pforkToken.getAddress(), depositAmount);
      
      await dex.connect(user1).makeOrder(
        ethers.ZeroAddress,
        ethers.parseEther("0.5"),
        await pforkToken.getAddress(),
        depositAmount,
        0,
        ethers.ZeroAddress
      );
      
      const balanceBefore = await dex.tokens(await pforkToken.getAddress(), user1.address);
      const feeAccountBefore = await dex.feeAccount();
      const orderCountBefore = await dex.orderCount();
      const orderBefore = await dex.orders(1);
      
      const PforkDexV2 = await ethers.getContractFactory("PforkDex", user1);
      await expect(
        upgrades.upgradeProxy(await dex.getAddress(), PforkDexV2)
      ).to.be.reverted;
      
      expect(await dex.tokens(await pforkToken.getAddress(), user1.address)).to.equal(balanceBefore);
      expect(await dex.feeAccount()).to.equal(feeAccountBefore);
      expect(await dex.orderCount()).to.equal(orderCountBefore);
      
      const orderAfter = await dex.orders(1);
      expect(orderAfter.trader).to.equal(orderBefore.trader);
      expect(orderAfter.amountGive).to.equal(orderBefore.amountGive);
      expect(orderAfter.amountGet).to.equal(orderBefore.amountGet);
    });

    it("Should maintain critical storage after successful upgrade", async function () {
      const { dex, pforkToken, owner, feeAccount } = await loadFixture(deployDexFixture);
      
      const depositAmount = ethers.parseEther("123.456");
      await pforkToken.connect(owner).approve(await dex.getAddress(), depositAmount);
      await dex.connect(owner).depositToken(await pforkToken.getAddress(), depositAmount);
      
      const orderCount = await dex.orderCount();
      const feeBps = await dex.feeBps();
      const pforkAddr = await dex.pforkToken();
      const ownerBalance = await dex.tokens(await pforkToken.getAddress(), owner.address);
      
      const PforkDexV2 = await ethers.getContractFactory("PforkDex");
      const upgraded = await upgrades.upgradeProxy(await dex.getAddress(), PforkDexV2);
      
      expect(await upgraded.orderCount()).to.equal(orderCount);
      expect(await upgraded.feeBps()).to.equal(feeBps);
      expect(await upgraded.pforkToken()).to.equal(pforkAddr);
      expect(await upgraded.feeAccount()).to.equal(feeAccount.address);
      expect(await upgraded.tokens(await pforkToken.getAddress(), owner.address)).to.equal(ownerBalance);
    });

    it("Should prevent re-initialization after deployment", async function () {
      const { dex, feeAccount, pforkToken } = await loadFixture(deployDexFixture);
      
      await expect(
        dex.initialize(feeAccount.address, 30, await pforkToken.getAddress())
      ).to.be.revertedWithCustomError(dex, "InvalidInitialization");
    });

    it("Should prevent re-initialization after upgrade", async function () {
      const { dex, owner, feeAccount, pforkToken } = await loadFixture(deployDexFixture);
      
      const PforkDexV2 = await ethers.getContractFactory("PforkDex");
      const upgraded = await upgrades.upgradeProxy(await dex.getAddress(), PforkDexV2);
      
      await expect(
        upgraded.initialize(feeAccount.address, 30, await pforkToken.getAddress())
      ).to.be.revertedWithCustomError(upgraded, "InvalidInitialization");
    });

    it("Should maintain owner after upgrade", async function () {
      const { dex, owner } = await loadFixture(deployDexFixture);
      
      const ownerBefore = await dex.owner();
      
      const PforkDexV2 = await ethers.getContractFactory("PforkDex");
      const upgraded = await upgrades.upgradeProxy(await dex.getAddress(), PforkDexV2);
      
      expect(await upgraded.owner()).to.equal(ownerBefore);
      expect(await upgraded.owner()).to.equal(owner.address);
    });

    it("Should allow only owner to upgrade even after transfer", async function () {
      const { dex, owner, user1, attacker } = await loadFixture(deployDexFixture);
      
      await dex.connect(owner).transferOwnership(user1.address);
      
      const PforkDexV2 = await ethers.getContractFactory("PforkDex", user1);
      await expect(
        upgrades.upgradeProxy(await dex.getAddress(), PforkDexV2)
      ).to.not.be.reverted;
      
      const PforkDexV3 = await ethers.getContractFactory("PforkDex", attacker);
      await expect(
        upgrades.upgradeProxy(await dex.getAddress(), PforkDexV3)
      ).to.be.reverted;
      
      const PforkDexV4 = await ethers.getContractFactory("PforkDex", owner);
      await expect(
        upgrades.upgradeProxy(await dex.getAddress(), PforkDexV4)
      ).to.be.reverted;
    });

    it("Should preserve verified token list after upgrade", async function () {
      const { dex, owner } = await loadFixture(deployDexFixture);
      
      const MockERC20 = await ethers.getContractFactory("MockPforkToken");
      const token1 = await MockERC20.deploy("Token1", "TK1");
      const token2 = await MockERC20.deploy("Token2", "TK2");
      await token1.waitForDeployment();
      await token2.waitForDeployment();
      
      await dex.connect(owner).verifyToken(await token1.getAddress(), true);
      await dex.connect(owner).verifyToken(await token2.getAddress(), true);
      
      const token1Verified = await dex.verifiedTokens(await token1.getAddress());
      const token2Verified = await dex.verifiedTokens(await token2.getAddress());
      
      const PforkDexV2 = await ethers.getContractFactory("PforkDex");
      const upgraded = await upgrades.upgradeProxy(await dex.getAddress(), PforkDexV2);
      
      expect(await upgraded.verifiedTokens(await token1.getAddress())).to.equal(token1Verified);
      expect(await upgraded.verifiedTokens(await token2.getAddress())).to.equal(token2Verified);
    });
  });

  describe("Economic Attack Vectors", function () {
    it("Should handle partial fill rounding without loss of funds", async function () {
      const { dex, pforkToken, gasToken, user1, user2, feeAccount } = await loadFixture(deployDexFixture);
      
      await pforkToken.connect(user1).approve(await dex.getAddress(), ethers.parseEther("1000"));
      await dex.connect(user1).depositToken(await pforkToken.getAddress(), ethers.parseEther("1000"));
      
      await gasToken.connect(user2).approve(await dex.getAddress(), ethers.parseEther("3"));
      await dex.connect(user2).depositToken(await gasToken.getAddress(), ethers.parseEther("3"));
      
      await dex.connect(user1).makeOrder(
        await gasToken.getAddress(),
        ethers.parseEther("3"),
        await pforkToken.getAddress(),
        ethers.parseEther("1000"),
        0,
        ethers.ZeroAddress
      );
      
      const user1PforkBefore = await dex.tokens(await pforkToken.getAddress(), user1.address);
      const user2PforkBefore = await dex.tokens(await pforkToken.getAddress(), user2.address);
      const feePforkBefore = await dex.tokens(await pforkToken.getAddress(), feeAccount.address);
      
      await dex.connect(user2).fillOrder(1, ethers.parseEther("1"));
      
      const user1PforkAfter = await dex.tokens(await pforkToken.getAddress(), user1.address);
      const user2PforkAfter = await dex.tokens(await pforkToken.getAddress(), user2.address);
      const feePforkAfter = await dex.tokens(await pforkToken.getAddress(), feeAccount.address);
      
      const totalPforkBefore = user1PforkBefore + user2PforkBefore + feePforkBefore;
      const totalPforkAfter = user1PforkAfter + user2PforkAfter + feePforkAfter;
      
      expect(totalPforkAfter).to.equal(totalPforkBefore);
    });

    it("Should correctly apply PFORK discount when balance meets threshold", async function () {
      const { dex, pforkToken, owner, user1, user2, feeAccount, initialFeeBps } = await loadFixture(deployDexFixture);
      
      const minBalance = ethers.parseEther("1000");
      const discountBps = 1500;
      
      await dex.connect(owner).setPforkDiscount(minBalance, discountBps);
      
      await pforkToken.connect(user1).approve(await dex.getAddress(), ethers.parseEther("2000"));
      await dex.connect(user1).depositToken(await pforkToken.getAddress(), ethers.parseEther("2000"));
      
      const tradeAmount = ethers.parseEther("100");
      
      await dex.connect(user1).makeOrder(
        ethers.ZeroAddress,
        ethers.parseEther("1"),
        await pforkToken.getAddress(),
        tradeAmount,
        0,
        ethers.ZeroAddress
      );
      
      const feeBalanceBefore = await dex.tokens(await pforkToken.getAddress(), feeAccount.address);
      
      await dex.connect(user2).fillOrder(1, ethers.parseEther("1"), { value: ethers.parseEther("1") });
      
      const feeBalanceAfter = await dex.tokens(await pforkToken.getAddress(), feeAccount.address);
      const actualFee = feeBalanceAfter - feeBalanceBefore;
      const expectedFee = (tradeAmount * BigInt(discountBps)) / 10000n;
      
      expect(actualFee).to.equal(expectedFee);
      expect(actualFee).to.be.lessThan((tradeAmount * BigInt(initialFeeBps)) / 10000n);
    });

    it("Should handle maximum fee rate (100%) without overflow", async function () {
      const { dex, pforkToken, owner, user1, user2, feeAccount } = await loadFixture(deployDexFixture);
      
      await dex.connect(owner).setFeeBps(10000);
      
      const depositAmount = ethers.parseEther("100");
      await pforkToken.connect(user1).approve(await dex.getAddress(), depositAmount);
      await dex.connect(user1).depositToken(await pforkToken.getAddress(), depositAmount);
      
      await dex.connect(user1).makeOrder(
        ethers.ZeroAddress,
        ethers.parseEther("0.5"),
        await pforkToken.getAddress(),
        depositAmount,
        0,
        ethers.ZeroAddress
      );
      
      const user2BalanceBefore = await dex.tokens(await pforkToken.getAddress(), user2.address);
      const feeBalanceBefore = await dex.tokens(await pforkToken.getAddress(), feeAccount.address);
      
      await dex.connect(user2).fillOrder(1, ethers.parseEther("0.5"), { value: ethers.parseEther("0.5") });
      
      const user2BalanceAfter = await dex.tokens(await pforkToken.getAddress(), user2.address);
      const feeBalanceAfter = await dex.tokens(await pforkToken.getAddress(), feeAccount.address);
      
      expect(user2BalanceAfter).to.equal(user2BalanceBefore);
      expect(feeBalanceAfter - feeBalanceBefore).to.equal(depositAmount);
    });
  });

  describe("Gas Griefing and DoS", function () {
    it("Should allow order cancellation with reasonable gas costs", async function () {
      const { dex, pforkToken, attacker } = await loadFixture(deployDexFixture);
      
      await pforkToken.connect(attacker).approve(await dex.getAddress(), ethers.parseEther("1000"));
      await dex.connect(attacker).depositToken(await pforkToken.getAddress(), ethers.parseEther("1000"));
      
      const orderIds = [];
      for (let i = 0; i < 5; i++) {
        await dex.connect(attacker).makeOrder(
          ethers.ZeroAddress,
          ethers.parseEther("0.1"),
          await pforkToken.getAddress(),
          ethers.parseEther("10"),
          0,
          ethers.ZeroAddress
        );
        orderIds.push(i + 1);
      }
      
      for (const orderId of orderIds) {
        const balanceBefore = await dex.tokens(await pforkToken.getAddress(), attacker.address);
        const tx = await dex.connect(attacker).cancelOrder(orderId);
        const receipt = await tx.wait();
        
        expect(receipt.gasUsed).to.be.lessThan(100000n);
        
        const balanceAfter = await dex.tokens(await pforkToken.getAddress(), attacker.address);
        expect(balanceAfter).to.be.greaterThan(balanceBefore);
      }
    });

    it("Should enforce gas efficiency for common operations", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      const amount = ethers.parseEther("100");
      await pforkToken.connect(user1).approve(await dex.getAddress(), amount);
      
      const depositTx = await dex.connect(user1).depositToken(await pforkToken.getAddress(), amount);
      const depositReceipt = await depositTx.wait();
      expect(depositReceipt.gasUsed).to.be.lessThan(120000n);
      
      const makeOrderTx = await dex.connect(user1).makeOrder(
        ethers.ZeroAddress,
        ethers.parseEther("0.4"),
        await pforkToken.getAddress(),
        amount,
        0,
        ethers.ZeroAddress
      );
      const makeOrderReceipt = await makeOrderTx.wait();
      expect(makeOrderReceipt.gasUsed).to.be.lessThan(200000n);
      
      const cancelTx = await dex.connect(user1).cancelOrder(1);
      const cancelReceipt = await cancelTx.wait();
      expect(cancelReceipt.gasUsed).to.be.lessThan(100000n);
    });
  });

  describe("Cross-Token Isolation", function () {
    it("Should maintain separate balances per token", async function () {
      const { dex, pforkToken, gasToken, user1 } = await loadFixture(deployDexFixture);
      
      const pforkAmount = ethers.parseEther("100");
      const gasAmount = ethers.parseEther("50");
      
      await pforkToken.connect(user1).approve(await dex.getAddress(), pforkAmount);
      await dex.connect(user1).depositToken(await pforkToken.getAddress(), pforkAmount);
      
      await gasToken.connect(user1).approve(await dex.getAddress(), gasAmount);
      await dex.connect(user1).depositToken(await gasToken.getAddress(), gasAmount);
      
      const pforkBalance = await dex.tokens(await pforkToken.getAddress(), user1.address);
      const gasBalance = await dex.tokens(await gasToken.getAddress(), user1.address);
      
      expect(pforkBalance).to.equal(pforkAmount);
      expect(gasBalance).to.equal(gasAmount);
      
      await dex.connect(user1).withdrawToken(await pforkToken.getAddress(), pforkAmount / 2n);
      
      const pforkBalanceAfter = await dex.tokens(await pforkToken.getAddress(), user1.address);
      const gasBalanceAfter = await dex.tokens(await gasToken.getAddress(), user1.address);
      
      expect(pforkBalanceAfter).to.equal(pforkAmount / 2n);
      expect(gasBalanceAfter).to.equal(gasAmount);
    });

    it("Should reject unverified token deposits", async function () {
      const { dex, user1 } = await loadFixture(deployDexFixture);
      
      const MockERC20 = await ethers.getContractFactory("MockPforkToken");
      const unverifiedToken = await MockERC20.deploy("Unverified", "UNVER");
      await unverifiedToken.waitForDeployment();
      
      await unverifiedToken.mint(user1.address, ethers.parseEther("1000"));
      await unverifiedToken.connect(user1).approve(await dex.getAddress(), ethers.parseEther("100"));
      
      await expect(
        dex.connect(user1).depositToken(await unverifiedToken.getAddress(), ethers.parseEther("100"))
      ).to.be.revertedWith("Token not verified");
      
      const balance = await dex.tokens(await unverifiedToken.getAddress(), user1.address);
      expect(balance).to.equal(0);
    });

    it("Should prevent trading unverified tokens in orders", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      const MockERC20 = await ethers.getContractFactory("MockPforkToken");
      const unverifiedToken = await MockERC20.deploy("Unverified", "UNVER");
      await unverifiedToken.waitForDeployment();
      
      await pforkToken.connect(user1).approve(await dex.getAddress(), ethers.parseEther("100"));
      await dex.connect(user1).depositToken(await pforkToken.getAddress(), ethers.parseEther("100"));
      
      await expect(
        dex.connect(user1).makeOrder(
          await unverifiedToken.getAddress(),
          ethers.parseEther("1"),
          await pforkToken.getAddress(),
          ethers.parseEther("100"),
          0,
          ethers.ZeroAddress
        )
      ).to.be.reverted;
    });
  });
});
