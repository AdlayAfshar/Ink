import { useQuery } from "@tanstack/react-query";

import { listWordsInList, wordListKeys, type WordListRef } from "../api/lists";
import { useAuth } from "../auth/useAuth";

/**
 * Beside the menu: the words in the list under the pointer, with the
 * selected ones in green.
 */
export function ListPreview({
  list,
  top,
  selectedIds,
  side = "right",
}: {
  list: WordListRef;
  top: number;
  selectedIds: Set<string>;
  // Which side of the menu it opens on.
  side?: "left" | "right" | "below";
}) {
  const { user } = useAuth();
  const words = useQuery({
    queryKey: wordListKeys.words(user?.id ?? "", list.id, 1),
    queryFn: () => listWordsInList(list.id, 1),
    enabled: Boolean(user),
  });
  const items = words.data?.items ?? [];
  const more = (words.data?.total ?? 0) - items.length;

  return (
    <div className={`list-preview ${side}`} style={{ top }} aria-hidden="true">
      <strong>{list.name}</strong>
      {words.isPending ? (
        <span className="muted">Loading…</span>
      ) : items.length === 0 ? (
        <span className="muted">No words yet</span>
      ) : (
        <ul>
          {items.map((item) => (
            <li key={item.id} className={selectedIds.has(item.id) ? "is-selected" : undefined}>
              {item.word}
            </li>
          ))}
          {more > 0 && <li className="muted">+{more} more</li>}
        </ul>
      )}
    </div>
  );
}
