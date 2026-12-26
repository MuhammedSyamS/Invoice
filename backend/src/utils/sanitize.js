/**
 * Removes immutable/Mongoose-managed metadata fields before passing a payload
 * to `$set` in `findOneAndUpdate(..., { upsert: true })`.
 * Preserves the existing document's original `_id` and `createdAt` in MongoDB.
 */
export const stripMongoMeta = (input = {}) => {
  const clean = { ...(input || {}) };
  delete clean._id;
  delete clean.__v;
  delete clean.createdAt;
  delete clean.updatedAt;
  return clean;
};

export default stripMongoMeta;
