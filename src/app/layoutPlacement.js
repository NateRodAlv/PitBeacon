function overlaps(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function cloneLayout(layout) {
  return Object.fromEntries(
    Object.entries(layout).map(([id, position]) => [id, { ...position }]),
  );
}

function findPosition(layout, width, height, cols, rows, preferred) {
  const candidates = [];
  for (let y = 0; y + height <= rows; y++) {
    for (let x = 0; x + width <= cols; x++) {
      const position = { x, y, width, height };
      if (Object.values(layout).some((other) => overlaps(position, other))) {
        continue;
      }
      candidates.push(position);
    }
  }
  candidates.sort(
    (a, b) =>
      Math.abs(a.x - preferred.x) +
        Math.abs(a.y - preferred.y) -
        (Math.abs(b.x - preferred.x) + Math.abs(b.y - preferred.y)) ||
      a.y - b.y ||
      a.x - b.x,
  );
  return candidates[0] || null;
}

export function findOpenPosition(
  layout,
  width,
  height,
  cols,
  rows,
  preferred = { x: 0, y: 0 },
) {
  return findPosition(layout, width, height, cols, rows, preferred);
}

export function getOverlappingCardIds(layout, cardId, position) {
  return Object.entries(layout)
    .filter(([id, other]) => id !== cardId && overlaps(position, other))
    .map(([id]) => id);
}

export function resolveCardMove(layout, cardId, x, y, cols, rows) {
  const movingCard = layout[cardId];
  if (!movingCard) return null;

  const target = {
    x: Math.max(0, Math.min(x, cols - movingCard.width)),
    y: Math.max(0, Math.min(y, rows - movingCard.height)),
    width: movingCard.width,
    height: movingCard.height,
  };
  const displacedIds = getOverlappingCardIds(layout, cardId, target).sort(
    (a, b) =>
      layout[a].y - layout[b].y ||
      layout[a].x - layout[b].x ||
      a.localeCompare(b),
  );
  const result = cloneLayout(layout);
  result[cardId] = target;
  displacedIds.forEach((id) => delete result[id]);

  for (const id of displacedIds) {
    const original = layout[id];
    let position = findPosition(
      result,
      original.width,
      original.height,
      cols,
      rows,
      original,
    );

    if (!position) {
      const sizes = [];
      for (let width = Math.min(original.width, cols); width >= 1; width--) {
        for (let height = Math.min(original.height, rows); height >= 1; height--) {
          if (width === original.width && height === original.height) continue;
          sizes.push({ width, height });
        }
      }
      sizes.sort(
        (a, b) =>
          b.width * b.height - a.width * a.height ||
          b.width - a.width ||
          b.height - a.height,
      );
      for (const size of sizes) {
        position = findPosition(
          result,
          size.width,
          size.height,
          cols,
          rows,
          original,
        );
        if (position) break;
      }
    }

    if (!position) return null;
    result[id] = position;
  }

  return result;
}
