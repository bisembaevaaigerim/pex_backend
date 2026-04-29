const express = require('express');
const router = express.Router();
const Stock = require('../models/Stock');
const { authMiddleware } = require('../middleware/auth');

router.get('/', async (req, res) => {
  try {
    const stocks = await Stock.find({}).sort({ createdAt: -1 });
    res.json(stocks);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/:ticker', async (req, res) => {
  try {
    const stock = await Stock.findOne({
      ticker: req.params.ticker.toUpperCase(),
    });
    if (!stock) return res.status(404).json({ message: 'Stock not found' });
    res.json(stock);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/', authMiddleware, async (req, res) => {
  try {
    const { ticker, price, description } = req.body;

    const existingOwnerStock = await Stock.findOne({ owner: req.user._id });
    if (existingOwnerStock) {
      return res.status(400).json({
        message: `You already own stock $${existingOwnerStock.ticker}`,
      });
    }

    if (!ticker || !price) {
      return res.status(400).json({ message: 'Ticker and price are required' });
    }

    const upperTicker = ticker.toUpperCase();

    const existingTicker = await Stock.findOne({ ticker: upperTicker });
    if (existingTicker) {
      return res.status(400).json({ message: 'Ticker already exists' });
    }

    const stock = new Stock({
      ticker: upperTicker,
      price: parseFloat(price),
      owner: req.user._id,
      ownerUsername: req.user.username,
      description: description || '',
      priceHistory: [{ price: parseFloat(price) }],
    });

    await stock.save();
    res.status(201).json(stock);
  } catch (error) {
    console.error('Create stock error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

const createPriceRoute = (broadcast) => {
  router.patch('/:ticker/price', authMiddleware, async (req, res) => {
    try {
      const { price } = req.body;
      if (!price || isNaN(price) || parseFloat(price) <= 0) {
        return res.status(400).json({ message: 'Valid price required' });
      }

      const stock = await Stock.findOne({
        ticker: req.params.ticker.toUpperCase(),
      });

      if (!stock) return res.status(404).json({ message: 'Stock not found' });

      if (stock.owner.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Forbidden: not the owner' });
      }

      const newPrice = parseFloat(price);
      stock.price = newPrice;
      stock.priceHistory.push({ price: newPrice });

      if (stock.priceHistory.length > 50) {
        stock.priceHistory = stock.priceHistory.slice(-50);
      }

      await stock.save();

      broadcast({
        type: 'TICKER_UPDATE',
        payload: { ticker: stock.ticker, price: stock.price },
      });

      res.json(stock);
    } catch (error) {
      console.error('Update price error:', error);
      res.status(500).json({ message: 'Server error' });
    }
  });

  return router;
};

module.exports = { router, createPriceRoute };
