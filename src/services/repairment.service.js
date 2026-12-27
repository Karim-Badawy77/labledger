const mongoose = require('mongoose');
const Repairment = require('../models/repairment.model');
const Item = require('../models/item.model');
const History = require('../models/history.model');
const ApiError = require('../utils/api-error');
const { buildFieldChanges, plain } = require('./history.service');

const EDITABLE = ['serial_num', 'owner', 'status', 'repaired', 'golden', 'closure_document', 'external_field_test', 'field_test_date', 'repairer', 'spare_part', 'updates', 'delivered_to', 'delivered_by', 'delivered_at'];
function assertId(id) { if (!mongoose.isObjectIdOrHexString(id)) throw new ApiError(400, 'Invalid repairment id'); }
function assertItemId(id) { if (!mongoose.isObjectIdOrHexString(id)) throw new ApiError(400, 'Invalid item id'); }

function deliveryFields(status, recipient, deliveredAt) {
  if (status !== 'delivered') return {};
  if (typeof recipient !== 'string' || !recipient.trim()) throw new ApiError(400, 'delivered_to is required for delivered repairments');
  return { delivered_at: deliveredAt || new Date() };
}

async function createRepairment(itemId, payload) {
  assertItemId(itemId);
  if (payload.repaired && payload.golden) throw new ApiError(400, 'A repairment cannot be both repaired and golden');
  return mongoose.connection.transaction(async (session) => {
    const item = await Item.findOne({ _id: itemId, deleted: false }).session(session);
    if (!item) throw new ApiError(404, 'Item not found');
    const delivery = deliveryFields(payload.status, payload.delivered_to, payload.delivered_at);
    const existingRepairmentCount = await Repairment.countDocuments({ item_id: item._id, deleted: false }).session(session);
    const repairment = await new Repairment({ ...payload, ...delivery, item_id: item._id }).save({ session });
    const itemIncrement = { edit_count: 1 };
    if (existingRepairmentCount === item.total_quantity) {
      itemIncrement.total_quantity = 1;
      itemIncrement.available_quantity = 1;
    }
    await Item.updateOne({ _id: item._id }, { $inc: itemIncrement }, { session });
    if (repairment.status === 'delivered') {
      await Item.updateOne({ _id: item._id, available_quantity: { $gt: 0 } }, { $inc: { available_quantity: -1 } }, { session });
    }
    await History.create([{ item_id: item._id, repairment_id: repairment._id, fields: Object.keys(repairment.toObject()).filter((key) => !['_id', '__v', 'item_id', 'createdAt', 'updatedAt'].includes(key)).map((field_name) => ({ field_name, from: null, to: plain(repairment[field_name]) })) }], { session });
    return repairment;
  });
}

async function listRepairments(itemId, { includeDeleted = false } = {}) {
  assertItemId(itemId);
  return Repairment.find({ item_id: itemId, ...(includeDeleted ? {} : { deleted: false }) }).sort({ createdAt: 1 });
}
async function getRepairment(id, { includeDeleted = false } = {}) {
  assertId(id);
  const row = await Repairment.findOne({ _id: id, ...(includeDeleted ? {} : { deleted: false }) });
  if (!row) throw new ApiError(404, 'Repairment not found');
  const history = await History.find({ repairment_id: row._id }).sort({ date: 1 });
  const repairment = row.toObject();
  // Mongoose supplies the default when the stored repairment lacks the field.
  if (row.$isDefault('closure_document')) delete repairment.closure_document;
  return { ...repairment, history };
}

async function updateRepairment(id, patch) {
  assertId(id);
  return mongoose.connection.transaction(async (session) => {
    const repairment = await Repairment.findOne({ _id: id, deleted: false }).session(session);
    if (!repairment) throw new ApiError(404, 'Repairment not found');
    if ((patch.repaired ?? repairment.repaired) && (patch.golden ?? repairment.golden)) {
      throw new ApiError(400, 'A repairment cannot be both repaired and golden');
    }
    const before = repairment.toObject();
    const nextStatus = patch.status ?? repairment.status;
    if (nextStatus === 'delivered' && ['status', 'delivered_to', 'delivered_at'].some((key) => Object.hasOwn(patch, key))) {
      const recipient = Object.hasOwn(patch, 'delivered_to') ? patch.delivered_to : repairment.delivered_to;
      const deliveredAt = patch.delivered_at || (before.status === 'delivered' ? repairment.delivered_at : undefined);
      patch = { ...patch, ...deliveryFields(nextStatus, recipient, deliveredAt) };
    } else if (nextStatus !== 'delivered' && before.status === 'delivered') {
      patch = { ...patch, delivered_at: undefined };
    }
    for (const key of EDITABLE) {
      if (!Object.hasOwn(patch, key)) continue;
      repairment[key] = key === 'updates'
        ? [...(repairment.updates || []), ...(patch.updates || [])]
        : patch[key];
    }
    if (repairment.closure_document !== before.closure_document) {
      repairment.closure_document_date = repairment.closure_document === true ? new Date() : undefined;
    }
    const fields = buildFieldChanges(before, repairment.toObject(), [...EDITABLE, 'closure_document_date']);
    if (!fields.length) return repairment;
    await repairment.save({ session });
    if (repairment.status === 'delivered' && before.status !== 'delivered') {
      await Item.updateOne({ _id: repairment.item_id, deleted: false, available_quantity: { $gt: 0 } }, { $inc: { available_quantity: -1 } }, { session });
      const remaining = await Repairment.countDocuments({ item_id: repairment.item_id, deleted: false, status: { $ne: 'delivered' } }).session(session);
      if (remaining === 0 || (!before.golden && !await Repairment.exists({
        item_id: repairment.item_id, deleted: false, status: { $ne: 'delivered' }, golden: { $ne: true },
      }).session(session))) {
        await Item.updateOne({ _id: repairment.item_id, deleted: false }, { $set: { under_repairment: false } }, { session });
      }
    } else if (before.status === 'delivered' && repairment.status !== 'delivered') {
      await Item.updateOne({
        _id: repairment.item_id, deleted: false, $expr: { $lt: ['$available_quantity', '$total_quantity'] },
      }, { $inc: { available_quantity: 1 } }, { session });
    }
    await Item.updateOne({ _id: repairment.item_id, deleted: false }, { $inc: { edit_count: 1 } }, { session });
    await History.create([{ item_id: repairment.item_id, repairment_id: repairment._id, fields }], { session });
    return repairment;
  });
}

async function softDeleteRepairment(id) {
  assertId(id);
  return mongoose.connection.transaction(async (session) => {
    const repairment = await Repairment.findById(id).session(session);
    if (!repairment) throw new ApiError(404, 'Repairment not found');
    if (repairment.deleted) throw new ApiError(409, 'Repairment is already deleted');
    repairment.deleted = true;
    await repairment.save({ session });
    await Item.updateOne({ _id: repairment.item_id, deleted: false }, { $inc: { edit_count: 1 } }, { session });
    await History.create([{ item_id: repairment.item_id, repairment_id: repairment._id, fields: [{ field_name: 'deleted', from: false, to: true }] }], { session });
    return repairment;
  });
}

async function syncRepairments(item, session) {
  const count = await Repairment.countDocuments({ item_id: item._id, deleted: false }).session(session);
  if (count > 0) return [];
  const created = [];
  if (!item.under_repairment) return created;
  for (let i = 0; i < item.total_quantity; i += 1) created.push(await new Repairment({ item_id: item._id, status: 'repairing' }).save({ session }));
  return created;
}

module.exports = { createRepairment, listRepairments, getRepairment, updateRepairment, softDeleteRepairment, syncRepairments, deliveryFields };
