/**
 * Shared `toJSON` options for every schema, so API responses look the same everywhere:
 * `id` (string) instead of `_id`, no `__v`, and never password/reset secrets or the token version.
 * Server code keeps using `doc._id`; this only shapes what is serialized.
 */
export const apiJsonOptions = {
  virtuals: true,
  versionKey: false,
  transform(_doc: unknown, ret: Record<string, unknown>) {
    const { _id, __v, passwordHash, passwordReset, tokenVersion, id, ...rest } = ret
    void [__v, passwordHash, passwordReset, tokenVersion]
    return { id: id ?? (_id === undefined ? undefined : String(_id)), ...rest }
  },
}
