const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");
const { time, loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

describe("PforkDex - Adversarial Security Tests", function () {
  async function deployDexFixture() {
    const [owner, feeAccount, attacker, victim, user1] = await ethers.getSigners();

    const MockERC20 = await ethers.getContractFactory("MockPforkToken");
    const pforkToken = await MockERC20.deploy("PFORK Token", "PFORK");
    await pforkToken.waitForDeployment();

    const initialFeeBps = 30;
    
    const PforkDex = await ethers.getContractFactory("PforkDex");
    const dex = await upgrades.deployProxy(
      PforkDex,
      [feeAccount.address, initialFeeBps, await pforkToken.getAddress()],
      { initializer: "initialize", kind: "uups" }
    );
    await dex.waitForDeployment();

    await pforkToken.mint(attacker.address, ethers.parseEther("100000"));
    await pforkToken.mint(victim.address, ethers.parseEther("100000"));
    await pforkToken.mint(user1.address, ethers.parseEther("100000"));

    return { dex, pforkToken, owner, feeAccount, attacker, victim, user1, initialFeeBps };
  }

  describe("Malicious ERC20 Token Tests", function () {
    it("Should handle tokens that return false on transfer", async function () {
      const { dex, owner } = await loadFixture(deployDexFixture);
      
      const MaliciousToken = await ethers.getContractFactory("MaliciousToken");
      const maliciousToken = await MaliciousToken.deploy("Evil", "EVIL");
      await maliciousToken.waitForDeployment();
      
      await dex.connect(owner).setVerifiedToken(await maliciousToken.getAddress(), true);
      
      await expect(
        dex.depositToken(await maliciousToken.getAddress(), ethers.parseEther("100"))
      ).to.be.reverted;
    });

    it("Should handle tokens with fee-on-transfer", async function () {
      const { dex, owner } = await loadFixture(deployDexFixture);
      
      const FeeToken = await ethers.getContractFactory("FeeOnTransferToken");
      const feeToken = await FeeToken.deploy("Fee Token", "FEE", 100);
      await feeToken.waitForDeployment();
      
      await dex.connect(owner).setVerifiedToken(await feeToken.getAddress(), true);
    });

    it("Should handle tokens that revert on transfer", async function () {
      const { dex, owner } = await loadFixture(deployDexFixture);
      
      const RevertToken = await ethers.getContractFactory("RevertToken");
      const revertToken = await RevertToken.deploy("Revert", "REV");
      await revertToken.waitForDeployment();
      
      await dex.connect(owner).setVerifiedToken(await revertToken.getAddress(), true);
      
      await expect(
        dex.depositToken(await revertToken.getAddress(), ethers.parseEther("100"))
      ).to.be.reverted;
    });
  });

  describe("Order Book Griefing Attacks", function () {
    it("Should handle spam orders (many small orders)", async function () {
      const { dex, pforkToken, attacker } = await loadFixture(deployDexFixture);
      
      const depositAmount = ethers.parseEther("1000");
      await pforkToken.connect(attacker).approve(await dex.getAddress(), depositAmount);
      await dex.connect(attacker).depositToken(await pforkToken.getAddress(), depositAmount);
      
      const gasUsed = [];
      for (let i = 0; i < 10; i++) {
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
      expect(avgGas).to.be.lessThan(150000n);
    });

    it("Should prevent order book poisoning with expired orders", async function () {
      const { dex, pforkToken, attacker } = await loadFixture(deployDexFixture);
      
      const depositAmount = ethers.parseEther("100");
      await pforkToken.connect(attacker).approve(await dex.getAddress(), depositAmount);
      await dex.connect(attacker).depositToken(await pforkToken.getAddress(), depositAmount);
      
      const expiry = (await time.latest()) + 1;
      
      await dex.connect(attacker).makeOrder(
        ethers.ZeroAddress,
        ethers.parseEther("0.4"),
        await pforkToken.getAddress(),
        ethers.parseEther("100"),
        expiry,
        ethers.ZeroAddress
      );
      
      await time.increase(2);
      
      await expect(
        dex.fillOrder(1, ethers.parseEther("0.4"))
      ).to.be.revertedWith("Order expired");
    });

    it("Should handle dust orders (extremely small amounts)", async function () {
      const { dex, pforkToken, attacker } = await loadFixture(deployDexFixture);
      
      const depositAmount = ethers.parseEther("1");
      await pforkToken.connect(attacker).approve(await dex.getAddress(), depositAmount);
      await dex.connect(attacker).depositToken(await pforkToken.getAddress(), depositAmount);
      
      const dustAmount = 1n;
      
      await expect(
        dex.connect(attacker).makeOrder(
          ethers.ZeroAddress,
          dustAmount,
          await pforkToken.getAddress(),
          dustAmount,
          0,
          ethers.ZeroAddress
        )
      ).to.not.be.reverted;
    });
  });

  describe("Front-Running Attack Scenarios", function () {
    it("Should demonstrate front-running vulnerability on public orders", async function () {
      const { dex, pforkToken, victim, attacker } = await loadFixture(deployDexFixture);
      
      await pforkToken.connect(victim).approve(await dex.getAddress(), ethers.parseEther("100"));
      await dex.connect(victim).depositToken(await pforkToken.getAddress(), ethers.parseEther("100"));
      
      const tx = await dex.connect(victim).makeOrder(
        ethers.ZeroAddress,
        ethers.parseEther("0.3"),
        await pforkToken.getAddress(),
        ethers.parseEther("100"),
        0,
        ethers.ZeroAddress
      );
      
      await tx.wait();
      
      await pforkToken.connect(attacker).approve(await dex.getAddress(), ethers.parseEther("100"));
      await dex.connect(attacker).depositToken(await pforkToken.getAddress(), ethers.parseEther("100"));
      
      await expect(
        dex.connect(attacker).fillOrder(1, ethers.parseEther("0.3"))
      ).to.not.be.reverted;
    });

    it("Should protect private orders from front-running", async function () {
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
      
      await pforkToken.connect(attacker).approve(await dex.getAddress(), ethers.parseEther("100"));
      await dex.connect(attacker).depositToken(await pforkToken.getAddress(), ethers.parseEther("100"));
      
      await expect(
        dex.connect(attacker).fillOrder(1, ethers.parseEther("0.3"))
      ).to.be.revertedWith("Not allowed taker");
    });
  });

  describe("Upgrade Security Tests", function () {
    it("Should reject upgrade from non-owner", async function () {
      const { dex, attacker } = await loadFixture(deployDexFixture);
      
      const PforkDexV2 = await ethers.getContractFactory("PforkDex", attacker);
      
      await expect(
        upgrades.upgradeProxy(await dex.getAddress(), PforkDexV2)
      ).to.be.reverted;
    });

    it("Should maintain state after failed upgrade attempt", async function () {
      const { dex, pforkToken, user1, feeAccount } = await loadFixture(deployDexFixture);
      
      const depositAmount = ethers.parseEther("100");
      await pforkToken.connect(user1).approve(await dex.getAddress(), depositAmount);
      await dex.connect(user1).depositToken(await pforkToken.getAddress(), depositAmount);
      
      const balanceBefore = await dex.tokens(await pforkToken.getAddress(), user1.address);
      const feeAccountBefore = await dex.feeAccount();
      
      const PforkDexV2 = await ethers.getContractFactory("PforkDex", user1);
      await expect(
        upgrades.upgradeProxy(await dex.getAddress(), PforkDexV2)
      ).to.be.reverted;
      
      expect(await dex.tokens(await pforkToken.getAddress(), user1.address))
        .to.equal(balanceBefore);
      expect(await dex.feeAccount()).to.equal(feeAccountBefore);
    });

    it("Should validate upgrade maintains critical storage", async function () {
      const { dex, pforkToken, owner, feeAccount } = await loadFixture(deployDexFixture);
      
      const orderCount = await dex.orderCount();
      const feeBps = await dex.feeBps();
      const pforkAddr = await dex.pforkToken();
      
      const PforkDexV2 = await ethers.getContractFactory("PforkDex");
      const upgraded = await upgrades.upgradeProxy(await dex.getAddress(), PforkDexV2);
      
      expect(await upgraded.orderCount()).to.equal(orderCount);
      expect(await upgraded.feeBps()).to.equal(feeBps);
      expect(await upgraded.pforkToken()).to.equal(pforkAddr);
      expect(await upgraded.feeAccount()).to.equal(feeAccount.address);
    });
  });

  describe("Economic Attack Vectors", function () {
    it("Should handle rounding errors in partial fills", async function () {
      const { dex, pforkToken, user1, attacker } = await loadFixture(deployDexFixture);
      
      await pforkToken.connect(user1).approve(await dex.getAddress(), ethers.parseEther("100"));
      await dex.connect(user1).depositToken(await pforkToken.getAddress(), ethers.parseEther("100"));
      
      const gasAmount = ethers.parseEther("0.000000000000000003");
      const pforkAmount = ethers.parseEther("1");
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      await dex.connect(user1).makeOrder(
        await pforkToken.getAddress(),
        pforkAmount,
        ethers.ZeroAddress,
        gasAmount,
        0,
        ethers.ZeroAddress
      );
      
      await pforkToken.connect(attacker).approve(await dex.getAddress(), pforkAmount);
      await dex.connect(attacker).depositToken(await pforkToken.getAddress(), pforkAmount);
      
      await expect(
        dex.connect(attacker).fillOrder(1, pforkAmount / 3n)
      ).to.not.be.reverted;
    });

    it("Should prevent fee manipulation through PFORK discount", async function () {
      const { dex, pforkToken, owner, user1, feeAccount, initialFeeBps } = await loadFixture(deployDexFixture);
      
      const minBalance = ethers.parseEther("1000");
      const discountBps = 0;
      
      await dex.connect(owner).setPforkDiscount(minBalance, discountBps);
      
      await pforkToken.connect(user1).approve(await dex.getAddress(), minBalance * 2n);
      await dex.connect(user1).depositToken(await pforkToken.getAddress(), minBalance * 2n);
      
      const gasAmount = ethers.parseEther("1");
      const pforkAmountToTrade = ethers.parseEther("100");
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      await dex.connect(user1).makeOrder(
        ethers.ZeroAddress,
        gasAmount,
        await pforkToken.getAddress(),
        pforkAmountToTrade,
        0,
        ethers.ZeroAddress
      );
      
      const feeBalanceBefore = await dex.tokens(await pforkToken.getAddress(), feeAccount.address);
      
      await dex.connect(user1).fillOrder(1, gasAmount);
      
      const feeBalanceAfter = await dex.tokens(await pforkToken.getAddress(), feeAccount.address);
      const expectedFee = pforkAmountToTrade * BigInt(initialFeeBps) / BigInt(10000);
      
      expect(feeBalanceAfter - feeBalanceBefore).to.equal(expectedFee);
    });

    it("Should handle maximum fee edge case (100%)", async function () {
      const { dex, pforkToken, owner, user1, attacker, feeAccount } = await loadFixture(deployDexFixture);
      
      await dex.connect(owner).setFeeBps(10000);
      
      await pforkToken.connect(user1).approve(await dex.getAddress(), ethers.parseEther("100"));
      await dex.connect(user1).depositToken(await pforkToken.getAddress(), ethers.parseEther("100"));
      
      await dex.connect(user1).depositGas({ value: ethers.parseEther("1") });
      await dex.connect(user1).makeOrder(
        ethers.ZeroAddress,
        ethers.parseEther("0.4"),
        await pforkToken.getAddress(),
        ethers.parseEther("100"),
        0,
        ethers.ZeroAddress
      );
      
      await pforkToken.connect(attacker).approve(await dex.getAddress(), ethers.parseEther("100"));
      await dex.connect(attacker).depositToken(await pforkToken.getAddress(), ethers.parseEther("100"));
      
      await expect(
        dex.connect(attacker).fillOrder(1, ethers.parseEther("0.4"))
      ).to.not.be.reverted;
      
      const feeBalance = await dex.tokens(await pforkToken.getAddress(), feeAccount.address);
      expect(feeBalance).to.equal(ethers.parseEther("100"));
    });
  });

  describe("Gas Griefing and DoS Vectors", function () {
    it("Should handle order cancellation spam", async function () {
      const { dex, pforkToken, attacker } = await loadFixture(deployDexFixture);
      
      await pforkToken.connect(attacker).approve(await dex.getAddress(), ethers.parseEther("1000"));
      await dex.connect(attacker).depositToken(await pforkToken.getAddress(), ethers.parseEther("1000"));
      
      const orderIds = [];
      for (let i = 0; i < 5; i++) {
        const tx = await dex.connect(attacker).makeOrder(
          ethers.ZeroAddress,
          ethers.parseEther("0.1"),
          await pforkToken.getAddress(),
          ethers.parseEther("10"),
          0,
          ethers.ZeroAddress
        );
        await tx.wait();
        orderIds.push(i + 1);
      }
      
      for (const orderId of orderIds) {
        await expect(dex.connect(attacker).cancelOrder(orderId))
          .to.not.be.reverted;
      }
    });

    it("Should measure gas costs for common operations", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      const amount = ethers.parseEther("100");
      await pforkToken.connect(user1).approve(await dex.getAddress(), amount);
      
      const depositTx = await dex.connect(user1).depositToken(await pforkToken.getAddress(), amount);
      const depositReceipt = await depositTx.wait();
      expect(depositReceipt.gasUsed).to.be.lessThan(100000n);
      
      const makeOrderTx = await dex.connect(user1).makeOrder(
        ethers.ZeroAddress,
        ethers.parseEther("0.4"),
        await pforkToken.getAddress(),
        amount,
        0,
        ethers.ZeroAddress
      );
      const makeOrderReceipt = await makeOrderTx.wait();
      expect(makeOrderReceipt.gasUsed).to.be.lessThan(150000n);
      
      const cancelTx = await dex.connect(user1).cancelOrder(1);
      const cancelReceipt = await cancelTx.wait();
      expect(cancelReceipt.gasUsed).to.be.lessThan(50000n);
    });
  });

  describe("Cross-Token Attack Scenarios", function () {
    it("Should prevent cross-token balance manipulation", async function () {
      const { dex, pforkToken, owner, user1 } = await loadFixture(deployDexFixture);
      
      const MockERC20 = await ethers.getContractFactory("MockPforkToken");
      const token2 = await MockERC20.deploy("Token2", "TK2");
      await token2.waitForDeployment();
      
      await dex.connect(owner).setVerifiedToken(await token2.getAddress(), true);
      
      await pforkToken.connect(user1).approve(await dex.getAddress(), ethers.parseEther("100"));
      await dex.connect(user1).depositToken(await pforkToken.getAddress(), ethers.parseEther("100"));
      
      const pforkBalance = await dex.tokens(await pforkToken.getAddress(), user1.address);
      const token2Balance = await dex.tokens(await token2.getAddress(), user1.address);
      
      expect(pforkBalance).to.equal(ethers.parseEther("100"));
      expect(token2Balance).to.equal(0);
    });

    it("Should reject unverified token trading", async function () {
      const { dex, user1 } = await loadFixture(deployDexFixture);
      
      const MockERC20 = await ethers.getContractFactory("MockPforkToken");
      const unverifiedToken = await MockERC20.deploy("Unverified", "UNVER");
      await unverifiedToken.waitForDeployment();
      
      await unverifiedToken.mint(user1.address, ethers.parseEther("1000"));
      await unverifiedToken.connect(user1).approve(await dex.getAddress(), ethers.parseEther("100"));
      
      await expect(
        dex.connect(user1).depositToken(await unverifiedToken.getAddress(), ethers.parseEther("100"))
      ).to.be.reverted;
    });
  });
});
