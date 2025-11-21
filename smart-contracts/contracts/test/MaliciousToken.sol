// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract MaliciousToken is ERC20 {
    constructor(string memory name, string memory symbol) ERC20(name, symbol) {
        _mint(msg.sender, 1000000 * 10**18);
    }

    function transfer(address, uint256) public pure override returns (bool) {
        return false;
    }

    function transferFrom(address, address, uint256) public pure override returns (bool) {
        return false;
    }
}

contract FeeOnTransferToken is ERC20 {
    uint256 public feePercent;
    address public feeRecipient;

    constructor(string memory name, string memory symbol, uint256 _feePercent) ERC20(name, symbol) {
        feePercent = _feePercent;
        feeRecipient = msg.sender;
        _mint(msg.sender, 1000000 * 10**18);
    }

    function transfer(address to, uint256 amount) public override returns (bool) {
        uint256 fee = (amount * feePercent) / 10000;
        uint256 amountAfterFee = amount - fee;
        _transfer(_msgSender(), to, amountAfterFee);
        if (fee > 0) {
            _transfer(_msgSender(), feeRecipient, fee);
        }
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) public override returns (bool) {
        address spender = _msgSender();
        _spendAllowance(from, spender, amount);
        uint256 fee = (amount * feePercent) / 10000;
        uint256 amountAfterFee = amount - fee;
        _transfer(from, to, amountAfterFee);
        if (fee > 0) {
            _transfer(from, feeRecipient, fee);
        }
        return true;
    }
}

contract RevertToken is ERC20 {
    constructor(string memory name, string memory symbol) ERC20(name, symbol) {
        _mint(msg.sender, 1000000 * 10**18);
    }

    function transfer(address, uint256) public pure override returns (bool) {
        revert("Transfer always reverts");
    }

    function transferFrom(address, address, uint256) public pure override returns (bool) {
        revert("TransferFrom always reverts");
    }
}
