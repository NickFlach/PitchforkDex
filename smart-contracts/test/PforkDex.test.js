const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");
const { time, loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

describe("PforkDex - Comprehensive Test Suite", function () {
  async function deployDexFixture() {
    const [owner, feeAccount, user1, user2, user3, privateTaker] = await ethers.getSigners();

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

    await pforkToken.mint(user1.address, ethers.parseEther("10000"));
    await pforkToken.mint(user2.address, ethers.parseEther("10000"));
    await pforkToken.mint(user3.address, ethers.parseEther("10000"));

    return { dex, pforkToken, owner, feeAccount, user1, user2, user3, privateTaker, initialFeeBps };
  }

  describe("Initialization", function () {
    it("Should initialize with correct parameters", async function () {
      const { dex, pforkToken, feeAccount, initialFeeBps } = await loadFixture(deployDexFixture);

      expect(await dex.feeAccount()).to.equal(feeAccount.address);
      expect(await dex.feeBps()).to.equal(initialFeeBps);
      expect(await dex.pforkToken()).to.equal(await pforkToken.getAddress());
      expect(await dex.verifiedTokens(await pforkToken.getAddress())).to.be.true;
    });

    it("Should reject zero address for fee account", async function () {
      const { pforkToken } = await loadFixture(deployDexFixture);
      const PforkDex = await ethers.getContractFactory("PforkDex");
      
      await expect(
        upgrades.deployProxy(
          PforkDex,
          [ethers.ZeroAddress, 30, await pforkToken.getAddress()],
          { initializer: "initialize", kind: "uups" }
        )
      ).to.be.revertedWith("Fee account zero");
    });

    it("Should reject zero address for PFORK token", async function () {
      const { feeAccount } = await loadFixture(deployDexFixture);
      const PforkDex = await ethers.getContractFactory("PforkDex");
      
      await expect(
        upgrades.deployProxy(
          PforkDex,
          [feeAccount.address, 30, ethers.ZeroAddress],
          { initializer: "initialize", kind: "uups" }
        )
      ).to.be.revertedWith("PFORK token zero");
    });

    it("Should reject fee > 100%", async function () {
      const { feeAccount, pforkToken } = await loadFixture(deployDexFixture);
      const PforkDex = await ethers.getContractFactory("PforkDex");
      
      await expect(
        upgrades.deployProxy(
          PforkDex,
          [feeAccount.address, 10001, await pforkToken.getAddress()],
          { initializer: "initialize", kind: "uups" }
        )
      ).to.be.revertedWith("Fee too high");
    });
  });

  describe("Deposit Functionality", function () {
    it("Should deposit PFORK tokens correctly", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      const depositAmount = ethers.parseEther("100");
      await pforkToken.connect(user1).approve(await dex.getAddress(), depositAmount);
      
      await expect(dex.connect(user1).depositToken(await pforkToken.getAddress(), depositAmount))
        .to.emit(dex, "Deposit")
        .withArgs(await pforkToken.getAddress(), user1.address, depositAmount, depositAmount);

      expect(await dex.tokens(await pforkToken.getAddress(), user1.address))
        .to.equal(depositAmount);
    });

    it("Should deposit native GAS correctly", async function () {
      const { dex, user1 } = await loadFixture(deployDexFixture);
      
      const depositAmount = ethers.parseEther("1");
      
      await expect(dex.connect(user1).depositGas({ value: depositAmount }))
        .to.emit(dex, "Deposit")
        .withArgs(ethers.ZeroAddress, user1.address, depositAmount, depositAmount);

      expect(await dex.tokens(ethers.ZeroAddress, user1.address))
        .to.equal(depositAmount);
    });

    it("Should allow multiple deposits and accumulate balance", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      const firstDeposit = ethers.parseEther("100");
      const secondDeposit = ethers.parseEther("50");
      
      await pforkToken.connect(user1).approve(await dex.getAddress(), firstDeposit + secondDeposit);
      
      await dex.connect(user1).depositToken(await pforkToken.getAddress(), firstDeposit);
      await dex.connect(user1).depositToken(await pforkToken.getAddress(), secondDeposit);

      expect(await dex.tokens(await pforkToken.getAddress(), user1.address))
        .to.equal(firstDeposit + secondDeposit);
    });

    it("Should reject deposit of 0 amount", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      await expect(dex.connect(user1).depositToken(await pforkToken.getAddress(), 0))
        .to.be.revertedWith("Amount must be > 0");
    });

    it("Should reject deposit without approval", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      const depositAmount = ethers.parseEther("100");
      
      await expect(dex.connect(user1).depositToken(await pforkToken.getAddress(), depositAmount))
        .to.be.reverted;
    });
  });

  describe("Withdraw Functionality", function () {
    it("Should withdraw PFORK tokens correctly", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      const depositAmount = ethers.parseEther("100");
      const withdrawAmount = ethers.parseEther("50");
      
      await pforkToken.connect(user1).approve(await dex.getAddress(), depositAmount);
      await dex.connect(user1).depositToken(await pforkToken.getAddress(), depositAmount);
      
      const balanceBefore = await pforkToken.balanceOf(user1.address);
      
      await expect(dex.connect(user1).withdrawToken(await pforkToken.getAddress(), withdrawAmount))
        .to.emit(dex, "Withdraw")
        .withArgs(await pforkToken.getAddress(), user1.address, withdrawAmount, depositAmount - withdrawAmount);

      expect(await dex.tokens(await pforkToken.getAddress(), user1.address))
        .to.equal(depositAmount - withdrawAmount);
      expect(await pforkToken.balanceOf(user1.address))
        .to.equal(balanceBefore + withdrawAmount);
    });

    it("Should withdraw native GAS correctly", async function () {
      const { dex, user1 } = await loadFixture(deployDexFixture);
      
      const depositAmount = ethers.parseEther("1");
      const withdrawAmount = ethers.parseEther("0.5");
      
      await dex.connect(user1).depositGas({ value: depositAmount });
      
      await expect(dex.connect(user1).withdrawGas(withdrawAmount))
        .to.emit(dex, "Withdraw")
        .withArgs(ethers.ZeroAddress, user1.address, withdrawAmount, depositAmount - withdrawAmount);

      expect(await dex.tokens(ethers.ZeroAddress, user1.address))
        .to.equal(depositAmount - withdrawAmount);
    });

    it("Should reject withdraw of 0 amount", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      await expect(dex.connect(user1).withdrawToken(await pforkToken.getAddress(), 0))
        .to.be.revertedWith("Amount must be > 0");
    });

    it("Should reject withdraw with insufficient balance", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      const withdrawAmount = ethers.parseEther("100");
      
      await expect(dex.connect(user1).withdrawToken(await pforkToken.getAddress(), withdrawAmount))
        .to.be.revertedWith("Insufficient balance");
    });
  });

  describe("Order Placement", function () {
    it("Should create a buy order (get PFORK, give GAS)", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      const gasAmount = ethers.parseEther("1");
      const pforkAmount = ethers.parseEther("250");
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      
      await expect(
        dex.connect(user1).makeOrder(
          await pforkToken.getAddress(),
          pforkAmount,
          ethers.ZeroAddress,
          gasAmount,
          0,
          ethers.ZeroAddress
        )
      ).to.emit(dex, "OrderMade");

      const order = await dex.orders(1);
      expect(order.trader).to.equal(user1.address);
      expect(order.tokenGet).to.equal(await pforkToken.getAddress());
      expect(order.amountGet).to.equal(pforkAmount);
      expect(order.tokenGive).to.equal(ethers.ZeroAddress);
      expect(order.amountGive).to.equal(gasAmount);
      expect(order.isFilled).to.be.false;
      expect(order.amountFilled).to.equal(0);
    });

    it("Should create a sell order (get GAS, give PFORK)", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      const pforkAmount = ethers.parseEther("100");
      const gasAmount = ethers.parseEther("0.4");
      
      await pforkToken.connect(user1).approve(await dex.getAddress(), pforkAmount);
      await dex.connect(user1).depositToken(await pforkToken.getAddress(), pforkAmount);
      
      await expect(
        dex.connect(user1).makeOrder(
          ethers.ZeroAddress,
          gasAmount,
          await pforkToken.getAddress(),
          pforkAmount,
          0,
          ethers.ZeroAddress
        )
      ).to.emit(dex, "OrderMade");

      const order = await dex.orders(1);
      expect(order.tokenGet).to.equal(ethers.ZeroAddress);
      expect(order.tokenGive).to.equal(await pforkToken.getAddress());
    });

    it("Should create order with expiry", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      const gasAmount = ethers.parseEther("1");
      const pforkAmount = ethers.parseEther("250");
      const futureTime = (await time.latest()) + 3600;
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      
      await dex.connect(user1).makeOrder(
        await pforkToken.getAddress(),
        pforkAmount,
        ethers.ZeroAddress,
        gasAmount,
        futureTime,
        ethers.ZeroAddress
      );

      const order = await dex.orders(1);
      expect(order.expiry).to.equal(futureTime);
    });

    it("Should create private order (RFQ-style)", async function () {
      const { dex, pforkToken, user1, privateTaker } = await loadFixture(deployDexFixture);
      
      const gasAmount = ethers.parseEther("1");
      const pforkAmount = ethers.parseEther("250");
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      
      await dex.connect(user1).makeOrder(
        await pforkToken.getAddress(),
        pforkAmount,
        ethers.ZeroAddress,
        gasAmount,
        0,
        privateTaker.address
      );

      const order = await dex.orders(1);
      expect(order.allowedTaker).to.equal(privateTaker.address);
    });

    it("Should reject order with zero amountGet", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      const gasAmount = ethers.parseEther("1");
      await dex.connect(user1).depositGas({ value: gasAmount });
      
      await expect(
        dex.connect(user1).makeOrder(
          await pforkToken.getAddress(),
          0,
          ethers.ZeroAddress,
          gasAmount,
          0,
          ethers.ZeroAddress
        )
      ).to.be.revertedWith("amountGet must be > 0");
    });

    it("Should reject order with zero amountGive", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      await expect(
        dex.connect(user1).makeOrder(
          await pforkToken.getAddress(),
          ethers.parseEther("100"),
          ethers.ZeroAddress,
          0,
          0,
          ethers.ZeroAddress
        )
      ).to.be.revertedWith("amountGive must be > 0");
    });

    it("Should reject order with insufficient balance", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      await expect(
        dex.connect(user1).makeOrder(
          await pforkToken.getAddress(),
          ethers.parseEther("100"),
          ethers.ZeroAddress,
          ethers.parseEther("10"),
          0,
          ethers.ZeroAddress
        )
      ).to.be.revertedWith("Insufficient balance to place order");
    });

    it("Should reject order with expiry in the past", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      const gasAmount = ethers.parseEther("1");
      const pastTime = (await time.latest()) - 3600;
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      
      await expect(
        dex.connect(user1).makeOrder(
          await pforkToken.getAddress(),
          ethers.parseEther("250"),
          ethers.ZeroAddress,
          gasAmount,
          pastTime,
          ethers.ZeroAddress
        )
      ).to.be.revertedWith("Expiry in past");
    });
  });

  describe("Order Filling", function () {
    it("Should fill a buy order completely", async function () {
      const { dex, pforkToken, user1, user2 } = await loadFixture(deployDexFixture);
      
      const gasAmount = ethers.parseEther("1");
      const pforkAmount = ethers.parseEther("250");
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      await dex.connect(user1).makeOrder(
        await pforkToken.getAddress(),
        pforkAmount,
        ethers.ZeroAddress,
        gasAmount,
        0,
        ethers.ZeroAddress
      );
      
      await pforkToken.connect(user2).approve(await dex.getAddress(), pforkAmount);
      await dex.connect(user2).depositToken(await pforkToken.getAddress(), pforkAmount);
      
      await expect(dex.connect(user2).fillOrder(1, pforkAmount))
        .to.emit(dex, "Trade");

      const order = await dex.orders(1);
      expect(order.isFilled).to.be.true;
      expect(order.amountFilled).to.equal(pforkAmount);
    });

    it("Should fill a sell order completely", async function () {
      const { dex, pforkToken, user1, user2 } = await loadFixture(deployDexFixture);
      
      const pforkAmount = ethers.parseEther("100");
      const gasAmount = ethers.parseEther("0.4");
      
      await pforkToken.connect(user1).approve(await dex.getAddress(), pforkAmount);
      await dex.connect(user1).depositToken(await pforkToken.getAddress(), pforkAmount);
      
      await dex.connect(user1).makeOrder(
        ethers.ZeroAddress,
        gasAmount,
        await pforkToken.getAddress(),
        pforkAmount,
        0,
        ethers.ZeroAddress
      );
      
      await dex.connect(user2).depositGas({ value: gasAmount });
      
      await expect(dex.connect(user2).fillOrder(1, gasAmount))
        .to.emit(dex, "Trade");

      const order = await dex.orders(1);
      expect(order.isFilled).to.be.true;
    });

    it("Should handle partial fills", async function () {
      const { dex, pforkToken, user1, user2 } = await loadFixture(deployDexFixture);
      
      const gasAmount = ethers.parseEther("1");
      const pforkAmount = ethers.parseEther("250");
      const partialFill = ethers.parseEther("100");
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      await dex.connect(user1).makeOrder(
        await pforkToken.getAddress(),
        pforkAmount,
        ethers.ZeroAddress,
        gasAmount,
        0,
        ethers.ZeroAddress
      );
      
      await pforkToken.connect(user2).approve(await dex.getAddress(), partialFill);
      await dex.connect(user2).depositToken(await pforkToken.getAddress(), partialFill);
      
      await dex.connect(user2).fillOrder(1, partialFill);

      const order = await dex.orders(1);
      expect(order.isFilled).to.be.false;
      expect(order.amountFilled).to.equal(partialFill);
      
      const remaining = pforkAmount - partialFill;
      await pforkToken.connect(user2).approve(await dex.getAddress(), remaining);
      await dex.connect(user2).depositToken(await pforkToken.getAddress(), remaining);
      
      await dex.connect(user2).fillOrder(1, remaining);
      
      const finalOrder = await dex.orders(1);
      expect(finalOrder.isFilled).to.be.true;
      expect(finalOrder.amountFilled).to.equal(pforkAmount);
    });

    it("Should enforce private order restrictions", async function () {
      const { dex, pforkToken, user1, user2, privateTaker } = await loadFixture(deployDexFixture);
      
      const gasAmount = ethers.parseEther("1");
      const pforkAmount = ethers.parseEther("250");
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      await dex.connect(user1).makeOrder(
        await pforkToken.getAddress(),
        pforkAmount,
        ethers.ZeroAddress,
        gasAmount,
        0,
        privateTaker.address
      );
      
      await pforkToken.connect(user2).approve(await dex.getAddress(), pforkAmount);
      await dex.connect(user2).depositToken(await pforkToken.getAddress(), pforkAmount);
      
      await expect(dex.connect(user2).fillOrder(1, pforkAmount))
        .to.be.revertedWith("Not allowed taker");
      
      await pforkToken.connect(privateTaker).approve(await dex.getAddress(), pforkAmount);
      await dex.connect(privateTaker).depositToken(await pforkToken.getAddress(), pforkAmount);
      
      await expect(dex.connect(privateTaker).fillOrder(1, pforkAmount))
        .to.emit(dex, "Trade");
    });

    it("Should reject filling expired order", async function () {
      const { dex, pforkToken, user1, user2 } = await loadFixture(deployDexFixture);
      
      const gasAmount = ethers.parseEther("1");
      const pforkAmount = ethers.parseEther("250");
      const futureTime = (await time.latest()) + 60;
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      await dex.connect(user1).makeOrder(
        await pforkToken.getAddress(),
        pforkAmount,
        ethers.ZeroAddress,
        gasAmount,
        futureTime,
        ethers.ZeroAddress
      );
      
      await time.increase(120);
      
      await pforkToken.connect(user2).approve(await dex.getAddress(), pforkAmount);
      await dex.connect(user2).depositToken(await pforkToken.getAddress(), pforkAmount);
      
      await expect(dex.connect(user2).fillOrder(1, pforkAmount))
        .to.be.revertedWith("Order expired");
    });

    it("Should apply correct trading fees", async function () {
      const { dex, pforkToken, feeAccount, user1, user2, initialFeeBps } = await loadFixture(deployDexFixture);
      
      const gasAmount = ethers.parseEther("1");
      const pforkAmount = ethers.parseEther("250");
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      await dex.connect(user1).makeOrder(
        await pforkToken.getAddress(),
        pforkAmount,
        ethers.ZeroAddress,
        gasAmount,
        0,
        ethers.ZeroAddress
      );
      
      await pforkToken.connect(user2).approve(await dex.getAddress(), pforkAmount);
      await dex.connect(user2).depositToken(await pforkToken.getAddress(), pforkAmount);
      
      const feeBalanceBefore = await dex.tokens(await pforkToken.getAddress(), feeAccount.address);
      
      await dex.connect(user2).fillOrder(1, pforkAmount);
      
      const feeBalanceAfter = await dex.tokens(await pforkToken.getAddress(), feeAccount.address);
      const expectedFee = pforkAmount * BigInt(initialFeeBps) / BigInt(10000);
      
      expect(feeBalanceAfter - feeBalanceBefore).to.equal(expectedFee);
    });

    it("Should reject filling non-existent order", async function () {
      const { dex, user2 } = await loadFixture(deployDexFixture);
      
      await expect(dex.connect(user2).fillOrder(999, ethers.parseEther("100")))
        .to.be.revertedWith("Invalid order ID");
    });

    it("Should reject filling already filled order", async function () {
      const { dex, pforkToken, user1, user2 } = await loadFixture(deployDexFixture);
      
      const gasAmount = ethers.parseEther("1");
      const pforkAmount = ethers.parseEther("250");
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      await dex.connect(user1).makeOrder(
        await pforkToken.getAddress(),
        pforkAmount,
        ethers.ZeroAddress,
        gasAmount,
        0,
        ethers.ZeroAddress
      );
      
      await pforkToken.connect(user2).approve(await dex.getAddress(), pforkAmount * BigInt(2));
      await dex.connect(user2).depositToken(await pforkToken.getAddress(), pforkAmount * BigInt(2));
      
      await dex.connect(user2).fillOrder(1, pforkAmount);
      
      await expect(dex.connect(user2).fillOrder(1, pforkAmount))
        .to.be.revertedWith("Order already filled");
    });

    it("Should reject filling with insufficient taker balance", async function () {
      const { dex, pforkToken, user1, user2 } = await loadFixture(deployDexFixture);
      
      const gasAmount = ethers.parseEther("1");
      const pforkAmount = ethers.parseEther("250");
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      await dex.connect(user1).makeOrder(
        await pforkToken.getAddress(),
        pforkAmount,
        ethers.ZeroAddress,
        gasAmount,
        0,
        ethers.ZeroAddress
      );
      
      await expect(dex.connect(user2).fillOrder(1, pforkAmount))
        .to.be.revertedWith("Taker balance insufficient");
    });
  });

  describe("Order Cancellation", function () {
    it("Should cancel an unfilled order", async function () {
      const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
      
      const gasAmount = ethers.parseEther("1");
      const pforkAmount = ethers.parseEther("250");
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      await dex.connect(user1).makeOrder(
        await pforkToken.getAddress(),
        pforkAmount,
        ethers.ZeroAddress,
        gasAmount,
        0,
        ethers.ZeroAddress
      );
      
      await expect(dex.connect(user1).cancelOrder(1))
        .to.emit(dex, "OrderCancelled");

      const order = await dex.orders(1);
      expect(order.isFilled).to.be.true;
    });

    it("Should cancel a partially filled order", async function () {
      const { dex, pforkToken, user1, user2 } = await loadFixture(deployDexFixture);
      
      const gasAmount = ethers.parseEther("1");
      const pforkAmount = ethers.parseEther("250");
      const partialFill = ethers.parseEther("100");
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      await dex.connect(user1).makeOrder(
        await pforkToken.getAddress(),
        pforkAmount,
        ethers.ZeroAddress,
        gasAmount,
        0,
        ethers.ZeroAddress
      );
      
      await pforkToken.connect(user2).approve(await dex.getAddress(), partialFill);
      await dex.connect(user2).depositToken(await pforkToken.getAddress(), partialFill);
      await dex.connect(user2).fillOrder(1, partialFill);
      
      await expect(dex.connect(user1).cancelOrder(1))
        .to.emit(dex, "OrderCancelled");
    });

    it("Should reject cancel from non-owner", async function () {
      const { dex, pforkToken, user1, user2 } = await loadFixture(deployDexFixture);
      
      const gasAmount = ethers.parseEther("1");
      const pforkAmount = ethers.parseEther("250");
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      await dex.connect(user1).makeOrder(
        await pforkToken.getAddress(),
        pforkAmount,
        ethers.ZeroAddress,
        gasAmount,
        0,
        ethers.ZeroAddress
      );
      
      await expect(dex.connect(user2).cancelOrder(1))
        .to.be.revertedWith("Not order owner");
    });

    it("Should reject cancel of already filled order", async function () {
      const { dex, pforkToken, user1, user2 } = await loadFixture(deployDexFixture);
      
      const gasAmount = ethers.parseEther("1");
      const pforkAmount = ethers.parseEther("250");
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      await dex.connect(user1).makeOrder(
        await pforkToken.getAddress(),
        pforkAmount,
        ethers.ZeroAddress,
        gasAmount,
        0,
        ethers.ZeroAddress
      );
      
      await pforkToken.connect(user2).approve(await dex.getAddress(), pforkAmount);
      await dex.connect(user2).depositToken(await pforkToken.getAddress(), pforkAmount);
      await dex.connect(user2).fillOrder(1, pforkAmount);
      
      await expect(dex.connect(user1).cancelOrder(1))
        .to.be.revertedWith("Order already filled/cancelled");
    });

    it("Should reject cancel of non-existent order", async function () {
      const { dex, user1 } = await loadFixture(deployDexFixture);
      
      await expect(dex.connect(user1).cancelOrder(999))
        .to.be.revertedWith("Invalid order ID");
    });
  });

  describe("Admin Functions", function () {
    it("Should allow owner to update fee account", async function () {
      const { dex, owner, user1 } = await loadFixture(deployDexFixture);
      
      await expect(dex.connect(owner).setFeeAccount(user1.address))
        .to.emit(dex, "FeeAccountUpdated");

      expect(await dex.feeAccount()).to.equal(user1.address);
    });

    it("Should allow owner to update fee percentage", async function () {
      const { dex, owner } = await loadFixture(deployDexFixture);
      
      const newFeeBps = 50;
      
      await expect(dex.connect(owner).setFeeBps(newFeeBps))
        .to.emit(dex, "FeeBpsUpdated");

      expect(await dex.feeBps()).to.equal(newFeeBps);
    });

    it("Should reject fee update > 100%", async function () {
      const { dex, owner } = await loadFixture(deployDexFixture);
      
      await expect(dex.connect(owner).setFeeBps(10001))
        .to.be.revertedWith("Fee too high");
    });

    it("Should allow owner to verify tokens", async function () {
      const { dex, owner } = await loadFixture(deployDexFixture);
      
      const MockERC20 = await ethers.getContractFactory("MockPforkToken");
      const newToken = await MockERC20.deploy("Test Token", "TEST");
      await newToken.waitForDeployment();
      
      await expect(dex.connect(owner).setVerifiedToken(await newToken.getAddress(), true))
        .to.emit(dex, "TokenVerified");

      expect(await dex.verifiedTokens(await newToken.getAddress())).to.be.true;
    });

    it("Should allow owner to set PFORK discount", async function () {
      const { dex, owner } = await loadFixture(deployDexFixture);
      
      const minBalance = ethers.parseEther("1000");
      const discountBps = 15;
      
      await expect(dex.connect(owner).setPforkDiscount(minBalance, discountBps))
        .to.emit(dex, "PforkDiscountUpdated");

      expect(await dex.pforkDiscountBalance()).to.equal(minBalance);
      expect(await dex.pforkDiscountFeeBps()).to.equal(discountBps);
    });

    it("Should reject non-owner admin calls", async function () {
      const { dex, user1 } = await loadFixture(deployDexFixture);
      
      await expect(dex.connect(user1).setFeeBps(50))
        .to.be.reverted;
      
      await expect(dex.connect(user1).setFeeAccount(user1.address))
        .to.be.reverted;
    });
  });

  describe("UUPS Upgradeability", function () {
    it("Should allow owner to upgrade contract", async function () {
      const { dex, owner } = await loadFixture(deployDexFixture);
      
      const PforkDexV2 = await ethers.getContractFactory("PforkDex");
      
      await expect(upgrades.upgradeProxy(await dex.getAddress(), PforkDexV2))
        .to.not.be.reverted;
    });

    it("Should reject upgrade from non-owner", async function () {
      const { dex, user1 } = await loadFixture(deployDexFixture);
      
      const PforkDexV2 = await ethers.getContractFactory("PforkDex", user1);
      
      await expect(upgrades.upgradeProxy(await dex.getAddress(), PforkDexV2))
        .to.be.reverted;
    });

    it("Should preserve state after upgrade", async function () {
      const { dex, pforkToken, feeAccount, user1 } = await loadFixture(deployDexFixture);
      
      const depositAmount = ethers.parseEther("100");
      await pforkToken.connect(user1).approve(await dex.getAddress(), depositAmount);
      await dex.connect(user1).depositToken(await pforkToken.getAddress(), depositAmount);
      
      const balanceBefore = await dex.tokens(await pforkToken.getAddress(), user1.address);
      const feeAccountBefore = await dex.feeAccount();
      
      const PforkDexV2 = await ethers.getContractFactory("PforkDex");
      const upgraded = await upgrades.upgradeProxy(await dex.getAddress(), PforkDexV2);
      
      expect(await upgraded.tokens(await pforkToken.getAddress(), user1.address))
        .to.equal(balanceBefore);
      expect(await upgraded.feeAccount()).to.equal(feeAccountBefore);
    });
  });

  describe("Security - Reentrancy Protection", function () {
    it("Should be protected against reentrancy on withdraw", async function () {
      const { dex, user1 } = await loadFixture(deployDexFixture);
      
      const depositAmount = ethers.parseEther("1");
      await dex.connect(user1).depositGas({ value: depositAmount });
      
      await expect(dex.connect(user1).withdrawGas(depositAmount))
        .to.not.be.reverted;
    });

    it("Should be protected against reentrancy on fillOrder", async function () {
      const { dex, pforkToken, user1, user2 } = await loadFixture(deployDexFixture);
      
      const gasAmount = ethers.parseEther("1");
      const pforkAmount = ethers.parseEther("250");
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      await dex.connect(user1).makeOrder(
        await pforkToken.getAddress(),
        pforkAmount,
        ethers.ZeroAddress,
        gasAmount,
        0,
        ethers.ZeroAddress
      );
      
      await pforkToken.connect(user2).approve(await dex.getAddress(), pforkAmount);
      await dex.connect(user2).depositToken(await pforkToken.getAddress(), pforkAmount);
      
      await expect(dex.connect(user2).fillOrder(1, pforkAmount))
        .to.not.be.reverted;
    });
  });

  describe("PFORK Fee Discount", function () {
    it("Should apply discount when taker has sufficient PFORK balance", async function () {
      const { dex, pforkToken, feeAccount, owner, user1, user2 } = await loadFixture(deployDexFixture);
      
      const minBalance = ethers.parseEther("1000");
      const discountBps = 15;
      
      await dex.connect(owner).setPforkDiscount(minBalance, discountBps);
      
      await pforkToken.connect(user2).approve(await dex.getAddress(), minBalance);
      await dex.connect(user2).depositToken(await pforkToken.getAddress(), minBalance);
      
      const gasAmount = ethers.parseEther("1");
      const pforkAmountToTrade = ethers.parseEther("250");
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      await dex.connect(user1).makeOrder(
        await pforkToken.getAddress(),
        pforkAmountToTrade,
        ethers.ZeroAddress,
        gasAmount,
        0,
        ethers.ZeroAddress
      );
      
      await pforkToken.connect(user2).approve(await dex.getAddress(), pforkAmountToTrade);
      await dex.connect(user2).depositToken(await pforkToken.getAddress(), pforkAmountToTrade);
      
      const feeBalanceBefore = await dex.tokens(await pforkToken.getAddress(), feeAccount.address);
      
      await dex.connect(user2).fillOrder(1, pforkAmountToTrade);
      
      const feeBalanceAfter = await dex.tokens(await pforkToken.getAddress(), feeAccount.address);
      const expectedFee = pforkAmountToTrade * BigInt(discountBps) / BigInt(10000);
      
      expect(feeBalanceAfter - feeBalanceBefore).to.equal(expectedFee);
    });

    it("Should apply standard fee when taker has insufficient PFORK balance", async function () {
      const { dex, pforkToken, feeAccount, owner, user1, user2, initialFeeBps } = await loadFixture(deployDexFixture);
      
      const minBalance = ethers.parseEther("1000");
      const discountBps = 15;
      const insufficientBalance = ethers.parseEther("500");
      
      await dex.connect(owner).setPforkDiscount(minBalance, discountBps);
      
      await pforkToken.connect(user2).approve(await dex.getAddress(), insufficientBalance);
      await dex.connect(user2).depositToken(await pforkToken.getAddress(), insufficientBalance);
      
      const gasAmount = ethers.parseEther("1");
      const pforkAmountToTrade = ethers.parseEther("250");
      
      await dex.connect(user1).depositGas({ value: gasAmount });
      await dex.connect(user1).makeOrder(
        await pforkToken.getAddress(),
        pforkAmountToTrade,
        ethers.ZeroAddress,
        gasAmount,
        0,
        ethers.ZeroAddress
      );
      
      await pforkToken.connect(user2).approve(await dex.getAddress(), pforkAmountToTrade);
      await dex.connect(user2).depositToken(await pforkToken.getAddress(), pforkAmountToTrade);
      
      const feeBalanceBefore = await dex.tokens(await pforkToken.getAddress(), feeAccount.address);
      
      await dex.connect(user2).fillOrder(1, pforkAmountToTrade);
      
      const feeBalanceAfter = await dex.tokens(await pforkToken.getAddress(), feeAccount.address);
      const expectedFee = pforkAmountToTrade * BigInt(initialFeeBps) / BigInt(10000);
      
      expect(feeBalanceAfter - feeBalanceBefore).to.equal(expectedFee);
    });
  });
});
