const express = require('express');
const History = require('../models/history.model');
const Item = require('../models/item.model');
const Repairment = require('../models/repairment.model');
const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 50);
    const { from, to, type = 'all' } = req.query;
    if (!['all', 'item', 'repairment'].includes(type)) {
      return res.status(400).json({ success: false, message: 'Invalid log type' });
    }
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      return res.status(400).json({ success: false, message: 'Invalid pagination' });
    }
    const date = {};
    for (const [value, operator] of [[from, '$gte'], [to, '$lte']]) {
      if (value === undefined) continue;
      if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
        return res.status(400).json({ success: false, message: 'Invalid date range' });
      }
      date[operator] = new Date(value);
    }
    if (date.$gte && date.$lte && date.$gte > date.$lte) {
      return res.status(400).json({ success: false, message: 'Start must precede end' });
    }
    const filter = Object.keys(date).length ? { date } : {};
    if (type === 'item') filter.repairment_id = null;
    if (type === 'repairment') filter.repairment_id = { $exists: true, $ne: null };
    const [logs, total] = await Promise.all([
      History.find(filter).sort({ date: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      History.countDocuments(filter),
    ]);
    // Classify using the stored ID, including when the referenced record was deleted.
    const itemIds = [...new Set(logs.map(log => String(log.item_id)))];
    const repairmentIds = [...new Set(logs.filter(log => log.repairment_id != null).map(log => String(log.repairment_id)))];
    const [items, repairments] = await Promise.all([
      Item.find({ _id: { $in: itemIds } }).select('name part_num').lean(),
      Repairment.find({ _id: { $in: repairmentIds } }).select('serial_num').lean(),
    ]);
    const itemMap = new Map(items.map(item => [String(item._id), item]));
    const repairmentMap = new Map(repairments.map(repairment => [String(repairment._id), repairment]));
    for (const log of logs) {
      log.log_type = log.repairment_id != null ? 'repairment' : 'item';
      log.item_id = itemMap.get(String(log.item_id)) || log.item_id;
      if (log.log_type === 'repairment') {
        log.repairment_id = repairmentMap.get(String(log.repairment_id)) || log.repairment_id;
      }
    }
    res.json({ success: true, data: { logs, total, page, limit } });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
