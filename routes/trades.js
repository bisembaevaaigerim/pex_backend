const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Stock = require('../models/Stock');
const { authMiddleware } = require('../middleware/auth');

router.post('/buy', authMiddleware, async (req, res) => {
  try {
    const { ticker, shares } = req.body;

    if (!ticker || !shares || isNaN(shares) || parseInt(shares) <= 0) {
      return res.status(400).json({ message: 'Valid ticker and shares required' });
    }

    const numShares = parseInt(shares);
    const upperTicker = ticker.toUpperCase();

    const stock = await Stock.findOne({ ticker: upperTicker });
    if (!stock) return res.status(404).json({ message: 'Stock not found' });

    const totalCost = stock.price * numShares;

    const user = await User.findById(req.user._id);

    if (user.walletBalance < totalCost) {
      return res.status(400).json({
        message: `Insufficient funds. Need $${totalCost.toFixed(2)}, have $${user.walletBalance.toFixed(2)}`,
      });
    }

    user.walletBalance = parseFloat((user.walletBalance - totalCost).toFixed(2));
    const currentShares = user.portfolio.get(upperTicker) || 0;
    user.portfolio.set(upperTicker, currentShares + numShares);
    user.markModified('portfolio');

    await user.save();

    res.json({
      message: `Bought ${numShares} shares of $${upperTicker} for $${totalCost.toFixed(2)}`,
      walletBalance: user.walletBalance,
      portfolio: Object.fromEntries(user.portfolio),
    });
  } catch (error) {
    console.error('Buy error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/sell', authMiddleware, async (req, res) => {
  try {
    const { ticker, shares } = req.body;

    if (!ticker || !shares || isNaN(shares) || parseInt(shares) <= 0) {
      return res.status(400).json({ message: 'Valid ticker and shares required' });
    }

    const numShares = parseInt(shares);
    const upperTicker = ticker.toUpperCase();

    const stock = await Stock.findOne({ ticker: upperTicker });
    if (!stock) return res.status(404).json({ message: 'Stock not found' });

    const user = await User.findById(req.user._id);
    const currentShares = user.portfolio.get(upperTicker) || 0;

    if (currentShares < numShares) {
      return res.status(400).json({
        message: `Not enough shares. You have ${currentShares}, trying to sell ${numShares}`,
      });
    }

    const totalRevenue = stock.price * numShares;

    user.walletBalance = parseFloat((user.walletBalance + totalRevenue).toFixed(2));
    const remaining = currentShares - numShares;
    if (remaining === 0) {
      user.portfolio.delete(upperTicker);
    } else {
      user.portfolio.set(upperTicker, remaining);
    }
    user.markModified('portfolio');

    await user.save();

    res.json({
      message: `Sold ${numShares} shares of $${upperTicker} for $${totalRevenue.toFixed(2)}`,
      walletBalance: user.walletBalance,
      portfolio: Object.fromEntries(user.portfolio),
    });
  } catch (error) {
    console.error('Sell error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
