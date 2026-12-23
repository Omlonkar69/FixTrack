const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema({
  _id: {
    type: String,
    required: true,
  },
  seq: {
    type: Number,
    default: 100,
    min: 0,
  },
});

counterSchema.statics.getNextSequence = async function getNextSequence(name = 'ticketId') {
  await this.updateOne(
    { _id: name },
    { $setOnInsert: { seq: 100 } },
    { upsert: true }
  );

  const counter = await this.findByIdAndUpdate(
    name,
    { $inc: { seq: 1 } },
    { returnDocument: 'after' }
  );

  return counter.seq;
};

module.exports = mongoose.model('Counter', counterSchema);
