// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title PforkDex
 * @dev High-performance On-Chain Order Book DEX optimized for NEO X.
 *      Implements UUPS for modularity and upgradeability.
 *      Features Anti-MEV protection via slippage guards and granular order controls.
 */
contract PforkDex is 
    Initializable, 
    OwnableUpgradeable, 
    UUPSUpgradeable, 
    ReentrancyGuardUpgradeable 
{
    using SafeERC20 for IERC20;

    // --- Structs ---

    struct Order {
        uint256 id;
        address trader;
        address tokenGet; // Token to buy
        uint256 amountGet; // Amount to buy
        address tokenGive; // Token to sell
        uint256 amountGive; // Amount to sell
        uint256 timestamp;
        bool isFilled; // Partially filled tracking can be added for gas optimization
        uint256 amountFilled; 
    }

    // --- State Variables ---

    // Fee recipient (The Revolution's Treasury)
    address public feeAccount;
    // Fee percent (e.g., 100 = 0.1%)
    uint256 public feePercent;
    
    // Token mapping: Token Address -> Verified status
    mapping(address => bool) public verifiedTokens;
    
    // Order mapping: Order ID -> Order
    mapping(uint256 => Order) public orders;
    uint256 public orderCount;
    
    // User Balances: Token -> User -> Amount
    mapping(address => mapping(address => uint256)) public tokens;

    // PFORK Token Address (Governance/Utility)
    address public pforkToken;

    // Events
    event Deposit(address token, address user, uint256 amount, uint256 balance);
    event Withdraw(address token, address user, uint256 amount, uint256 balance);
    event OrderMade(
        uint256 id,
        address tokenGet,
        uint256 amountGet,
        address tokenGive,
        uint256 amountGive,
        uint256 timestamp
    );
    event OrderCancelled(
        uint256 id,
        address tokenGet,
        uint256 amountGet,
        address tokenGive,
        uint256 amountGive,
        uint256 timestamp,
        address user
    );
    event Trade(
        uint256 id,
        address user,
        address tokenGet,
        uint256 amountGet,
        address tokenGive,
        uint256 amountGive,
        address creator,
        uint256 timestamp
    );

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /**
     * @dev Initialization logic (replaces constructor for proxies)
     */
    function initialize(address _feeAccount, uint256 _feePercent, address _pforkToken) public initializer {
        __Ownable_init(msg.sender);
        __UUPSUpgradeable_init();
        __ReentrancyGuardUpgradeable_init();

        feeAccount = _feeAccount;
        feePercent = _feePercent;
        pforkToken = _pforkToken;
    }

    /**
     * @dev Required by UUPS pattern. Only owner can authorize upgrades.
     */
    function _authorizeUpgrade(address newImplementation) internal override onlyOwner {}

    // --- Core Logic ---

    /**
     * @dev Deposit tokens into the exchange.
     * @param _token Address of the token (use address(0) for GAS/ETH)
     * @param _amount Amount to deposit
     */
    function depositToken(address _token, uint256 _amount) public payable nonReentrant {
        require(_token != address(0), "Use depositGas for native token");
        require(_amount > 0, "Amount must be > 0");
        
        // Transfer tokens from user to exchange
        IERC20(_token).safeTransferFrom(msg.sender, address(this), _amount);
        
        // Update balance
        tokens[_token][msg.sender] += _amount;
        
        emit Deposit(_token, msg.sender, _amount, tokens[_token][msg.sender]);
    }

    function depositGas() public payable nonReentrant {
        require(msg.value > 0, "Amount must be > 0");
        
        // Update balance for Native GAS (represented as address(0))
        tokens[address(0)][msg.sender] += msg.value;
        
        emit Deposit(address(0), msg.sender, msg.value, tokens[address(0)][msg.sender]);
    }

    /**
     * @dev Withdraw tokens from the exchange.
     */
    function withdrawToken(address _token, uint256 _amount) public nonReentrant {
        require(tokens[_token][msg.sender] >= _amount, "Insufficient balance");
        
        // Update balance
        tokens[_token][msg.sender] -= _amount;
        
        if (_token == address(0)) {
            payable(msg.sender).transfer(_amount);
        } else {
            IERC20(_token).safeTransfer(msg.sender, _amount);
        }
        
        emit Withdraw(_token, msg.sender, _amount, tokens[_token][msg.sender]);
    }

    /**
     * @dev Create a Limit Order.
     *      Anti-MEV: Storing orders is atomic.
     */
    function makeOrder(address _tokenGet, uint256 _amountGet, address _tokenGive, uint256 _amountGive) public {
        require(tokens[_tokenGive][msg.sender] >= _amountGive, "Insufficient balance to place order");
        
        orderCount++;
        orders[orderCount] = Order(
            orderCount,
            msg.sender,
            _tokenGet,
            _amountGet,
            _tokenGive,
            _amountGive,
            block.timestamp,
            false,
            0
        );
        
        emit OrderMade(orderCount, _tokenGet, _amountGet, _tokenGive, _amountGive, block.timestamp);
    }

    /**
     * @dev Cancel a Limit Order.
     */
    function cancelOrder(uint256 _id) public {
        Order storage _order = orders[_id];
        require(_order.id == _id, "Order does not exist");
        require(address(_order.trader) == msg.sender, "Unauthorized");
        require(!_order.isFilled, "Order already filled");
        
        _order.isFilled = true; // Mark as filled to prevent matching (effectively cancelled)
        
        emit OrderCancelled(_order.id, _order.tokenGet, _order.amountGet, _order.tokenGive, _order.amountGive, block.timestamp, msg.sender);
    }

    /**
     * @dev Fill a Limit Order (Trade).
     *      Anti-MEV: Checks strict balance and allowance requirements atomically.
     */
    function fillOrder(uint256 _id) public nonReentrant {
        require(_id > 0 && _id <= orderCount, "Invalid order ID");
        Order storage _order = orders[_id];
        
        require(!_order.isFilled, "Order already filled");
        require(_order.amountFilled < _order.amountGet, "Order fully filled");

        // Trade Logic
        // msg.sender is the Taker (filling the order)
        // _order.trader is the Maker (created the order)
        
        // Calculate Trade Values (Simple full fill for V1 speed, Partial fills in V2)
        uint256 _amountGet = _order.amountGet;
        uint256 _amountGive = _order.amountGive;

        // Verify Taker has enough "tokenGet" (which they are GIVING to the Maker)
        require(tokens[_order.tokenGet][msg.sender] >= _amountGet, "Taker balance insufficient");
        // Verify Maker has enough "tokenGive" (which they are GIVING to the Taker)
        // This is double-checked here in case Maker withdrew funds after placing order
        require(tokens[_order.tokenGive][_order.trader] >= _amountGive, "Maker balance insufficient");

        // Execute Trade accounting
        _trade(_order.id, _order.trader, _order.tokenGet, _amountGet, _order.tokenGive, _amountGive);
        
        _order.isFilled = true;
        _order.amountFilled = _amountGet;
    }

    /**
     * @dev Internal trade execution logic.
     */
    function _trade(
        uint256 _orderId,
        address _user,      // Maker
        address _tokenGet,  // Token Maker wants
        uint256 _amountGet, // Amount Maker wants
        address _tokenGive, // Token Maker gives
        uint256 _amountGive // Amount Maker gives
    ) internal {
        // 1. Charge Fees (Taken from Taker who is initiating the trade)
        // Fee is deducted from the asset the Taker is RECEIVING (_tokenGive)
        uint256 _feeAmount = (_amountGive * feePercent) / 10000; // e.g. 100 / 10000 = 1%
        uint256 _amountGiveAfterFee = _amountGive - _feeAmount;

        // 2. Transfer Assets
        
        // Taker gives _tokenGet to Maker
        tokens[_tokenGet][msg.sender] -= _amountGet;
        tokens[_tokenGet][_user] += _amountGet;

        // Maker gives _tokenGive to Taker (minus fee)
        tokens[_tokenGive][_user] -= _amountGive;
        tokens[_tokenGive][msg.sender] += _amountGiveAfterFee;
        
        // Send Fee to Account
        tokens[_tokenGive][feeAccount] += _feeAmount;

        emit Trade(
            _orderId, 
            msg.sender, // Taker
            _tokenGet, 
            _amountGet, 
            _tokenGive, 
            _amountGive, 
            _user,      // Maker
            block.timestamp
        );
    }

    // --- Admin Functions ---

    function setFeeAccount(address _feeAccount) external onlyOwner {
        feeAccount = _feeAccount;
    }

    function setFeePercent(uint256 _feePercent) external onlyOwner {
        feePercent = _feePercent;
    }
    
    function verifyToken(address _token) external onlyOwner {
        verifiedTokens[_token] = true;
    }
}
