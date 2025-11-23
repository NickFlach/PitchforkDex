                               // SPDX-License-Identifier: MIT
                               pragma solidity ^0.8.30;

                               import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
                               import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
                               import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
                               import "@openzeppelin/contracts-upgradeable/security/ReentrancyGuardUpgradeable.sol";
                               import "@openzeppelin/contracts-upgradeable/token/ERC20/IERC20Upgradeable.sol";
                               import "@openzeppelin/contracts-upgradeable/token/ERC20/utils/SafeERC20Upgradeable.sol";

                               /**
                                * @title PforkDex
                                * @dev On-chain order book DEX optimized for Neo X.
                                *      - PFORK and native GAS are primary trading assets.
                                *      - UUPS upgradeable (Ownable-controlled upgrades).
                                *      - Internal CEX-style balance model (deposit → trade → withdraw).
                                *      - Partial fills, per-order expiry, and RFQ-style private orders.
                                */
                               contract PforkDex is
                                   Initializable,
                                   OwnableUpgradeable,
                                   UUPSUpgradeable,
                                   ReentrancyGuardUpgradeable
                               {
                                   using SafeERC20Upgradeable for IERC20Upgradeable;

                                   // ------------------------------------------------------------------------
                                   // Types
                                   // ------------------------------------------------------------------------

                                   struct Order {
                                       uint256 id;
                                       address trader;
                                       address tokenGet;    // Token the maker wants to receive
                                       uint256 amountGet;   // Total amount maker wants to receive
                                       address tokenGive;   // Token the maker is offering
                                       uint256 amountGive;  // Total amount maker is offering
                                       uint256 timestamp;
                                       bool    isFilled;    // true if fully filled or cancelled
                                       uint256 amountFilled; // How much of amountGet has been filled so far (for partial fills)
                                       uint256 expiry;       // 0 = no expiry, else unix timestamp
                                       address allowedTaker; // 0 = public, else only this address can fill (RFQ-style)
                                   }

                                   // ------------------------------------------------------------------------
                                   // Constants
                                   // ------------------------------------------------------------------------

                                   /// @notice Native GAS is represented as the zero address in balances.
                                   address public constant NATIVE_GAS = address(0);

                                   // ------------------------------------------------------------------------
                                   // State
                                   // ------------------------------------------------------------------------

                                   /// @notice Fee recipient (The Revolution's Treasury)
                                   address public feeAccount;

                                   /// @notice Trading fee in basis points (bps). 100 = 1%, 10 = 0.1%.
                                   uint256 public feeBps;

                                   /// @notice PFORK token address (primary ERC-20 trading asset)
                                   address public pforkToken;

                                   /// @notice Mapping of tokens that are allowed to be traded (non-core tokens).
                                   ///         PFORK is auto-marked as verified in initialize.
                                   mapping(address => bool) public verifiedTokens;

                                   /// @notice Order ID → Order data
                                   mapping(uint256 => Order) public orders;
                                   uint256 public orderCount;

                                   /// @notice Internal balances: token → user → amount
                                   ///         token == address(0) is native GAS.
                                   mapping(address => mapping(address => uint256)) public tokens;

                                   /// @notice PFORK-based fee discount: if taker holds at least `pforkDiscountBalance`
                                   ///         in DEX balance, they pay `pforkDiscountFeeBps` instead of `feeBps`.
                                   uint256 public pforkDiscountBalance;  // minimum PFORK balance for discount
                                   uint256 public pforkDiscountFeeBps;   // discounted fee (bps), must be <= feeBps

                                   // ------------------------------------------------------------------------
                                   // Events
                                   // ------------------------------------------------------------------------

                                   event Deposit(address indexed token, address indexed user, uint256 amount, uint256 balance);
                                   event Withdraw(address indexed token, address indexed user, uint256 amount, uint256 balance);

                                   event OrderMade(
                                       uint256 indexed id,
                                       address indexed trader,
                                       address tokenGet,
                                       uint256 amountGet,
                                       address tokenGive,
                                       uint256 amountGive,
                                       uint256 expiry,
                                       address allowedTaker,
                                       uint256 timestamp
                                   );

                                   event OrderCancelled(
                                       uint256 indexed id,
                                       address indexed trader,
                                       address tokenGet,
                                       uint256 amountGet,
                                       address tokenGive,
                                       uint256 amountGive,
                                       uint256 timestamp
                                   );

                                   event Trade(
                                       uint256 indexed id,
                                       address indexed taker,
                                       address indexed maker,
                                       address tokenGet,
                                       uint256 amountGet,
                                       address tokenGive,
                                       uint256 amountGive,
                                       uint256 feeAmount,
                                       uint256 effectiveFeeBps,
                                       uint256 timestamp
                                   );

                                   event FeeAccountUpdated(address indexed oldAccount, address indexed newAccount);
                                   event FeeBpsUpdated(uint256 oldFeeBps, uint256 newFeeBps);
                                   event PforkDiscountUpdated(uint256 minBalance, uint256 discountBps);
                                   event TokenVerified(address indexed token, bool verified);

                                   // ------------------------------------------------------------------------
                                   // Constructor (disables initializers)
                                   // ------------------------------------------------------------------------

                                   /// @custom:oz-upgrades-unsafe-allow constructor
                                   constructor() {
                                       _disableInitializers();
                                   }

                                   // ------------------------------------------------------------------------
                                   // Initializer
                                   // ------------------------------------------------------------------------

                                   /**
                                    * @dev Initialization logic (for proxy).
                                    * @param _feeAccount Address that receives trading fees.
                                    * @param _feeBps Fee in basis points (bps). 100 = 1%, 10 = 0.1%. Must be <= 10_000.
                                    * @param _pforkToken PFORK ERC-20 token address.
                                    */
                                   function initialize(
                                       address _feeAccount,
                                       uint256 _feeBps,
                                       address _pforkToken
                                   ) public initializer {
                                       require(_feeAccount != address(0), "Fee account zero");
                                       require(_pforkToken != address(0), "PFORK token zero");
                                       require(_feeBps <= 10_000, "Fee too high"); // <= 100%

                                       __Ownable_init(msg.sender);
                                       __UUPSUpgradeable_init();
                                       __ReentrancyGuard_init();


                                       feeAccount = _feeAccount;
                                       feeBps = _feeBps;
                                       pforkToken = _pforkToken;

                                       // Core token (PFORK) is always considered verified
                                       verifiedTokens[_pforkToken] = true;
                                       emit TokenVerified(_pforkToken, true);
                                   }

                                   // ------------------------------------------------------------------------
                                   // UUPS Upgrade Authorization
                                   // ------------------------------------------------------------------------

                                   function _authorizeUpgrade(address newImplementation)
                                       internal
                                       override
                                       onlyOwner
                                   {}

                                   // ------------------------------------------------------------------------
                                   // Deposits / Withdrawals
                                   // ------------------------------------------------------------------------

                                   /**
                                    * @dev Deposit ERC-20 tokens into the DEX.
                                    *      Native GAS must use depositGas() instead.
                                    * @param _token ERC-20 token address.
                                    * @param _amount Amount to deposit.
                                    */
                                   function depositToken(address _token, uint256 _amount)
                                       external
                                       nonReentrant
                                   {
                                       require(_token != NATIVE_GAS, "Use depositGas for native token");
                                       require(_amount > 0, "Amount must be > 0");

                                       // If token is not core PFORK, it must be verified to be tradable.
                                       if (_token != pforkToken) {
                                           require(verifiedTokens[_token], "Token not verified");
                                       }

                                       IERC20Upgradeable(_token).safeTransferFrom(msg.sender, address(this), _amount);
                                       tokens[_token][msg.sender] += _amount;

                                       emit Deposit(_token, msg.sender, _amount, tokens[_token][msg.sender]);
                                   }

                                   /**
                                    * @dev Deposit native GAS into the DEX.
                                    */
                                   function depositGas() external payable nonReentrant {
                                       require(msg.value > 0, "Amount must be > 0");

                                       tokens[NATIVE_GAS][msg.sender] += msg.value;

                                       emit Deposit(NATIVE_GAS, msg.sender, msg.value, tokens[NATIVE_GAS][msg.sender]);
                                   }

                                   /**
                                    * @dev Withdraw tokens from the DEX.
                                    * @param _token Token address (NATIVE_GAS = native GAS).
                                    * @param _amount Amount to withdraw.
                                    */
                                   function withdrawToken(address _token, uint256 _amount)
                                       external
                                       nonReentrant
                                   {
                                       require(_amount > 0, "Amount must be > 0");
                                       require(tokens[_token][msg.sender] >= _amount, "Insufficient balance");

                                       tokens[_token][msg.sender] -= _amount;

                                       if (_token == NATIVE_GAS) {
                                           // Use call for safer gas forwarding
                                           (bool success, ) = payable(msg.sender).call{value: _amount}("");
                                           require(success, "Native transfer failed");
                                       } else {
                                           IERC20Upgradeable(_token).safeTransfer(msg.sender, _amount);
                                       }

                                       emit Withdraw(_token, msg.sender, _amount, tokens[_token][msg.sender]);
                                   }

                                   // ------------------------------------------------------------------------
                                   // Order Creation / Cancellation / Execution
                                   // ------------------------------------------------------------------------

                                   /**
                                    * @dev Create a limit order.
                                    * @param _tokenGet Token maker wants to receive.
                                    * @param _amountGet Total amount maker wants to receive.
                                    * @param _tokenGive Token maker will give.
                                    * @param _amountGive Total amount maker will give.
                                    * @param _expiry Unix timestamp after which the order cannot be filled (0 = no expiry).
                                    * @param _allowedTaker If non-zero, only this address can fill (RFQ-style private order).
                                    *
                                    * The maker must already hold `_amountGive` of `_tokenGive` inside the DEX.
                                    * Any non-core token (not PFORK, not GAS) must be verified.
                                    */
                                   function makeOrder(
                                       address _tokenGet,
                                       uint256 _amountGet,
                                       address _tokenGive,
                                       uint256 _amountGive,
                                       uint256 _expiry,
                                       address _allowedTaker
                                   ) external nonReentrant {
                                       require(_amountGet > 0, "amountGet must be > 0");
                                       require(_amountGive > 0, "amountGive must be > 0");
                                       require(tokens[_tokenGive][msg.sender] >= _amountGive, "Insufficient balance to place order");

                                       // Enforce PFORK/GAS-centric design:
                                       // Any token that is not PFORK or native GAS must be verified.
                                       if (_tokenGet != pforkToken && _tokenGet != NATIVE_GAS) {
                                           require(verifiedTokens[_tokenGet], "tokenGet not verified");
                                       }
                                       if (_tokenGive != pforkToken && _tokenGive != NATIVE_GAS) {
                                           require(verifiedTokens[_tokenGive], "tokenGive not verified");
                                       }

                                       // Optional sanity check on expiry: allow 0 or a timestamp in the future
                                       if (_expiry != 0) {
                                           require(_expiry > block.timestamp, "Expiry in past");
                                       }

                                       orderCount++;
                                       orders[orderCount] = Order({
                                           id: orderCount,
                                           trader: msg.sender,
                                           tokenGet: _tokenGet,
                                           amountGet: _amountGet,
                                           tokenGive: _tokenGive,
                                           amountGive: _amountGive,
                                           timestamp: block.timestamp,
                                           isFilled: false,
                                           amountFilled: 0,
                                           expiry: _expiry,
                                           allowedTaker: _allowedTaker
                                       });

                                       emit OrderMade(
                                           orderCount,
                                           msg.sender,
                                           _tokenGet,
                                           _amountGet,
                                           _tokenGive,
                                           _amountGive,
                                           _expiry,
                                           _allowedTaker,
                                           block.timestamp
                                       );
                                   }

                                   /**
                                    * @dev Cancel an existing order (maker only).
                                    */
                                   function cancelOrder(uint256 _id) external nonReentrant {
                                       Order storage _order = orders[_id];

                                       require(_order.id == _id, "Order does not exist");
                                       require(_order.trader == msg.sender, "Unauthorized");
                                       require(!_order.isFilled, "Order already filled");

                                       _order.isFilled = true; // mark as non-fillable (cancelled)

                                       emit OrderCancelled(
                                           _order.id,
                                           _order.trader,
                                           _order.tokenGet,
                                           _order.amountGet,
                                           _order.tokenGive,
                                           _order.amountGive,
                                           block.timestamp
                                       );
                                   }

                                   /**
                                    * @dev Fill an existing order (taker).
                                    *
                                    * @param _id Order ID.
                                    * @param _amountGetDesired Amount of `tokenGet` the taker wants to fill.
                                    *        - If 0, fill the entire remaining amount.
                                    *        - If > remaining, it is clamped to remaining.
                                    *
                                    * Anti-MEV basics:
                                    *  - Expiry check prevents stale orders from being sniped.
                                    *  - allowedTaker lets makers create RFQ-style private orders that
                                    *    cannot be stolen from the mempool by other takers.
                                    */
                                   function fillOrder(uint256 _id, uint256 _amountGetDesired)
                                       external
                                       nonReentrant
                                   {
                                       require(_id > 0 && _id <= orderCount, "Invalid order ID");

                                       Order storage _order = orders[_id];
                                       require(_order.id == _id, "Order does not exist");
                                       require(!_order.isFilled, "Order already filled");

                                       // Expiry check (if expiry set)
                                       if (_order.expiry != 0) {
                                           require(block.timestamp <= _order.expiry, "Order expired");
                                       }

                                       // RFQ-style: only the allowed taker can fill, if set
                                       if (_order.allowedTaker != address(0)) {
                                           require(_order.allowedTaker == msg.sender, "Not allowed taker");
                                       }

                                       uint256 remainingGet = _order.amountGet - _order.amountFilled;
                                       require(remainingGet > 0, "Order fully filled");

                                       // Determine actual fill size in amountGet
                                       uint256 amountGet = _amountGetDesired == 0 || _amountGetDesired > remainingGet
                                           ? remainingGet
                                           : _amountGetDesired;

                                       require(amountGet > 0, "Fill amount must be > 0");

                                       // Compute proportional amountGive (ceilDiv to slightly favor maker on rounding)
                                       uint256 amountGive = (_order.amountGive * amountGet + _order.amountGet - 1) / _order.amountGet;

                                       // Taker must have amountGet in _order.tokenGet
                                       require(tokens[_order.tokenGet][msg.sender] >= amountGet, "Taker balance insufficient");

                                       // Maker must still have amountGive locked
                                       require(tokens[_order.tokenGive][_order.trader] >= amountGive, "Maker balance insufficient");

                                       // Execute trade
                                       (uint256 feeAmount, uint256 effFeeBps) = _trade(
                                           _order.id,
                                           _order.trader,
                                           _order.tokenGet,
                                           amountGet,
                                           _order.tokenGive,
                                           amountGive
                                       );

                                       // Update order fill state
                                       _order.amountFilled += amountGet;
                                       if (_order.amountFilled >= _order.amountGet) {
                                           _order.isFilled = true;
                                       }

                                       emit Trade(
                                           _order.id,
                                           msg.sender,         // taker
                                           _order.trader,      // maker
                                           _order.tokenGet,
                                           amountGet,
                                           _order.tokenGive,
                                           amountGive,
                                           feeAmount,
                                           effFeeBps,
                                           block.timestamp
                                       );
                                   }

                                   /**
                                    * @dev Internal trade execution: updates internal balances and charges fees.
                                    * @param _orderId   Order ID being filled.
                                    * @param _maker     Order creator.
                                    * @param _tokenGet  Token the maker wants (taker gives this).
                                    * @param _amountGet Amount maker receives in this fill.
                                    * @param _tokenGive Token the maker gives (taker receives this).
                                    * @param _amountGive Amount maker pays in this fill (before fee).
                                    * @return feeAmount Amount of _tokenGive taken as fee.
                                    * @return effectiveFeeBps Fee tier actually applied (may be discounted).
                                    */
                                   function _trade(
                                       uint256 _orderId,
                                       address _maker,
                                       address _tokenGet,
                                       uint256 _amountGet,
                                       address _tokenGive,
                                       uint256 _amountGive
                                   ) internal returns (uint256 feeAmount, uint256 effectiveFeeBps) {
                                       // Determine fee tier based on taker's PFORK balance inside DEX
                                       effectiveFeeBps = feeBps;
                                       if (
                                           pforkDiscountBalance > 0 &&
                                           pforkDiscountFeeBps < feeBps &&
                                           tokens[pforkToken][msg.sender] >= pforkDiscountBalance
                                       ) {
                                           effectiveFeeBps = pforkDiscountFeeBps;
                                       }

                                       feeAmount = (_amountGive * effectiveFeeBps) / 10_000;
                                       uint256 amountGiveAfterFee = _amountGive - feeAmount;

                                       // 1. Taker → Maker: _tokenGet
                                       tokens[_tokenGet][msg.sender] -= _amountGet;
                                       tokens[_tokenGet][_maker] += _amountGet;

                                       // 2. Maker → Taker: _tokenGive (minus fee)
                                       tokens[_tokenGive][_maker] -= _amountGive;
                                       tokens[_tokenGive][msg.sender] += amountGiveAfterFee;

                                       // 3. Fee credited to feeAccount
                                       tokens[_tokenGive][feeAccount] += feeAmount;

                                       // _orderId is included in the Trade event emitted by fillOrder
                                   }

                                   // ------------------------------------------------------------------------
                                   // View Helpers / “Router” Functions
                                   // ------------------------------------------------------------------------

                                   /**
                                    * @dev Returns remaining amountGet for a given order (0 if filled or expired).
                                    */
                                   function remainingAmountGet(uint256 _id) external view returns (uint256) {
                                       Order storage _order = orders[_id];
                                       if (_order.id != _id) return 0;
                                       if (_order.isFilled) return 0;
                                       if (_order.expiry != 0 && block.timestamp > _order.expiry) return 0;

                                       return _order.amountGet - _order.amountFilled;
                                   }

                                   /**
                                    * @dev Pure quote helper: simulate filling an order from the perspective of a given taker.
                                    *
                                    * @param _id Order ID.
                                    * @param _amountGetDesired Desired amountGet to fill (0 = full remaining).
                                    * @param _taker Address for which to compute effective fee tier.
                                    *
                                    * Returns:
                                    *  - amountGet: actual amountGet that would be filled
                                    *  - amountGive: corresponding amountGive the maker would send
                                    *  - feeAmount: fee taken from amountGive
                                    *  - effectiveFeeBps: fee tier that would apply for `_taker`
                                    *
                                    * NOTE: This does NOT check balances, only order math & discounts.
                                    *       Frontends / off-chain routers can use this for slippage display.
                                    */
                                   function quoteOrder(
                                       uint256 _id,
                                       uint256 _amountGetDesired,
                                       address _taker
                                   )
                                       external
                                       view
                                       returns (
                                           uint256 amountGet,
                                           uint256 amountGive,
                                           uint256 feeAmount,
                                           uint256 effectiveFeeBps
                                       )
                                   {
                                       Order storage _order = orders[_id];
                                       require(_order.id == _id, "Order does not exist");

                                       // Expiry logic mirrors fillOrder
                                       if (_order.expiry != 0) {
                                           require(block.timestamp <= _order.expiry, "Order expired");
                                       }

                                       uint256 remainingGet = _order.amountGet - _order.amountFilled;
                                       require(remainingGet > 0, "Order fully filled");

                                       amountGet = _amountGetDesired == 0 || _amountGetDesired > remainingGet
                                           ? remainingGet
                                           : _amountGetDesired;

                                       require(amountGet > 0, "Fill amount must be > 0");

                                       // Same ceilDiv logic as in fillOrder
                                       amountGive = (_order.amountGive * amountGet + _order.amountGet - 1) / _order.amountGet;

                                       // Determine fee tier as if `_taker` was filling
                                       effectiveFeeBps = feeBps;
                                       if (
                                           pforkDiscountBalance > 0 &&
                                           pforkDiscountFeeBps < feeBps &&
                                           tokens[pforkToken][_taker] >= pforkDiscountBalance
                                       ) {
                                           effectiveFeeBps = pforkDiscountFeeBps;
                                       }

                                       feeAmount = (amountGive * effectiveFeeBps) / 10_000;
                                   }

                                   // ------------------------------------------------------------------------
                                   // Admin Functions
                                   // ------------------------------------------------------------------------

                                   /**
                                    * @dev Set the fee recipient account.
                                    */
                                   function setFeeAccount(address _feeAccount) external onlyOwner {
                                       require(_feeAccount != address(0), "Fee account zero");
                                       address old = feeAccount;
                                       feeAccount = _feeAccount;
                                       emit FeeAccountUpdated(old, _feeAccount);
                                   }

                                   /**
                                    * @dev Set base trading fee in basis points (bps). 100 = 1%, 10 = 0.1%.
                                    */
                                   function setFeeBps(uint256 _feeBps) external onlyOwner {
                                       require(_feeBps <= 10_000, "Fee too high");
                                       uint256 old = feeBps;
                                       feeBps = _feeBps;
                                       emit FeeBpsUpdated(old, _feeBps);
                                   }

                                   /**
                                    * @dev Configure PFORK-based fee discount.
                                    * @param _minBalance Minimum PFORK balance (in DEX) for discount (0 disables discount).
                                    * @param _discountBps Discounted fee in bps (must be <= feeBps).
                                    */
                                   function setPforkDiscount(uint256 _minBalance, uint256 _discountBps) external onlyOwner {
                                       require(_discountBps <= feeBps, "Discount > base fee");
                                       pforkDiscountBalance = _minBalance;
                                       pforkDiscountFeeBps = _discountBps;
                                       emit PforkDiscountUpdated(_minBalance, _discountBps);
                                   }

                                   /**
                                    * @dev Mark a token as verified/unverified.
                                    *      Any non-core token (not PFORK, not GAS) must be verified for use in orders.
                                    */
                                   function verifyToken(address _token, bool _verified) external onlyOwner {
                                       require(_token != address(0), "Token zero");
                                       // PFORK is always considered verified; do not allow "unverify" that conflicts.
                                       if (_token == pforkToken) {
                                           require(_verified, "PFORK must remain verified");
                                       }

                                       verifiedTokens[_token] = _verified;
                                       emit TokenVerified(_token, _verified);
                                   }

                                   // ------------------------------------------------------------------------
                                   // Storage Gap (for future upgrades)
                                   // ------------------------------------------------------------------------

                                   uint256[40] private __gap; // reduced from 42 after adding two new vars
                               }