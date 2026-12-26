const GROUPS = { N: 'n', S: 's', A: 'a', B: 'b', C: 'c' };

export function rankGroup(rank) {
  const m = /^([NSABC])\d?$/.exec(rank ?? '');
  return m ? GROUPS[m[1]] : null;
}

export function rankTag(rank, word) {
  const tag = document.createElement('span');
  tag.className = 'rank-tag';
  const label = document.createElement('span');
  label.className = 'rank-word';
  label.textContent = word;
  tag.append(label, rankBadge(rank));
  return tag;
}

export function rankBadge(rank) {
  const node = document.createElement('span');
  const group = rankGroup(rank);
  node.className = group ? `rank-badge is-${group}` : 'rank-badge';
  node.textContent = rank;
  return node;
}
