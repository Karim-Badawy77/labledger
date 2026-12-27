const mongoose = require('mongoose');

const sparePartSchema = new mongoose.Schema({
  part: { type: String, required: true, trim: true },
  price: { type: Number, required: true, min: 0 },
}, { _id: false });
const updateSchema = new mongoose.Schema({
  text: { type: String, required: true, trim: true },
  createdAt: { type: Date, default: Date.now },
});

const repairmentSchema = new mongoose.Schema({
  item_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
  serial_num: { type: String, trim: true },
  owner: { type: String, trim: true },
  status: { type: String, enum: ['unrepairable', 'repairing', 'awaiting_spare_part', 'delivered'], required: true },
  repaired: { type: Boolean, default: false },
  golden: { type: Boolean, default: false },
  closure_document: { type: Boolean, default: false },
  closure_document_date: { type: Date },
  delivered_to: { type: String, trim: true },
  delivered_by: { type: String, trim: true },
  delivered_at: { type: Date },
  external_field_test: { type: Boolean, default: false },
  field_test_date: { type: [Date], default: [] },
  repairer: { type: [String], default: [] },
  spare_part: { type: [sparePartSchema], default: [] },
  updates: { type: [updateSchema], default: [] },
  deleted: { type: Boolean, default: false },
}, { collection: 'repairments', timestamps: true });

repairmentSchema.pre('validate', function () {
  if (this.isNew) {
    this.closure_document_date = this.closure_document === true ? new Date() : undefined;
  }
});

repairmentSchema.index({ item_id: 1, deleted: 1, createdAt: 1 });

module.exports = mongoose.model('Repairment', repairmentSchema);
