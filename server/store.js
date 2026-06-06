/**
 * MongoDB-backed project store. The exported function signatures match the
 * previous file-based store, but they are now async (return Promises).
 *
 * `ownerKey` is whatever identity owns a project: "u:<userId>" for signed-in
 * users, or an anonymous browser key for logged-out visitors.
 */
const Project = require('./models/Project');
const User = require('./models/User');

function toListItem(p) {
  return {
    id: p.id,
    shareId: p.shareId,
    title: p.title,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

const store = {
  /** List a single owner's projects (lightweight), newest first, optional search. */
  async list(ownerKey, search) {
    const query = { ownerKey };
    if (search) {
      query.title = { $regex: search, $options: 'i' };
    }
    const docs = await Project.find(query).sort({ updatedAt: -1 }).lean();
    return docs.map(toListItem);
  },

  /** Get an owner's full project by id. */
  async getOwned(id, ownerKey) {
    return Project.findOne({ id, ownerKey }).lean();
  },

  /** Get a project publicly by its share id. */
  async getByShareId(shareId) {
    return Project.findOne({ shareId }).lean();
  },

  /** Create a new project. */
  async create({ title, html, css, js, ownerKey, userId }) {
    const project = await Project.create({
      ownerKey,
      userId: userId || null,
      title: title || 'Untitled',
      html: html || '',
      css: css || '',
      js: js || '',
    });
    return project.toObject();
  },

  /** Mark an owner's project as shared. Returns the project or null. */
  async markShared(id, ownerKey) {
    return Project.findOneAndUpdate(
      { id, ownerKey },
      { shared: true, sharedAt: new Date() },
      { new: true }
    ).lean();
  },

  /** Update an owner's project. Returns the updated project or null. */
  async update(id, ownerKey, { title, html, css, js }) {
    const fields = {};
    if (title !== undefined) fields.title = title;
    if (html !== undefined) fields.html = html;
    if (css !== undefined) fields.css = css;
    if (js !== undefined) fields.js = js;
    const updated = await Project.findOneAndUpdate({ id, ownerKey }, fields, {
      new: true,
    }).lean();
    return updated || null;
  },

  /** Delete an owner's project. Returns true if deleted. */
  async remove(id, ownerKey) {
    const res = await Project.deleteOne({ id, ownerKey });
    return res.deletedCount > 0;
  },

  // ----- Admin -----

  /** Aggregate stats for the admin dashboard. */
  async stats() {
    const [userCount, projectCount, sharedCount] = await Promise.all([
      User.countDocuments({}),
      Project.countDocuments({}),
      Project.countDocuments({ shared: true }),
    ]);
    return { userCount, projectCount, sharedCount };
  },

  /** List every project across all accounts, with owner details. */
  async listAll(search) {
    const query = {};
    if (search) query.title = { $regex: search, $options: 'i' };
    const docs = await Project.find(query)
      .sort({ updatedAt: -1 })
      .populate('userId', 'email name')
      .lean();
    return docs.map((p) => ({
      id: p.id,
      shareId: p.shareId,
      title: p.title,
      shared: p.shared,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      owner: p.userId
        ? { id: p.userId._id.toString(), email: p.userId.email, name: p.userId.name }
        : { id: null, email: 'unknown', name: '' },
    }));
  },

  /** Get any project by id (admin, no ownership check), with owner details. */
  async getAny(id) {
    const p = await Project.findOne({ id }).populate('userId', 'email name').lean();
    if (!p) return null;
    return {
      ...p,
      owner: p.userId
        ? { id: p.userId._id.toString(), email: p.userId.email, name: p.userId.name }
        : { id: null, email: 'unknown', name: '' },
    };
  },
};

module.exports = store;
