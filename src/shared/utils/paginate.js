export default async function paginate(
  Model,
  filter,
  { page, limit, sort = { createdAt: -1, _id: -1 }, select = "-__v", populate = [] }
) {
  let query = Model.find(filter)
    .sort(sort)
    .skip((page - 1) * limit)
    .limit(limit)
    .select(select);

  for (const option of populate) {
    query = query.populate(option);
  }

  const [items, total] = await Promise.all([query.lean(), Model.countDocuments(filter)]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}
