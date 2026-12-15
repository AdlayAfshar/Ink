import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { createList, refreshListData, type WordList } from "../api/lists";
import { useAuth } from "../auth/useAuth";

type NewListFormProps = {
  // Runs right after the list is created, before the data refreshes, such as
  // adding a word to the new list.
  afterCreate?: (list: WordList) => Promise<unknown>;
  onDone?: (list: WordList) => void;
  submitLabel?: string;
  autoFocus?: boolean;
};

export function NewListForm({
  afterCreate,
  onDone,
  submitLabel = "Create",
  autoFocus = false,
}: NewListFormProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const trimmed = name.trim();

  const create = useMutation({
    mutationFn: async (listName: string) => {
      const list = await createList(listName);
      await afterCreate?.(list);
      return list;
    },
    onSuccess: (list) => {
      setName("");
      onDone?.(list);
    },
    // Refresh even after a failed afterCreate: the list itself was made.
    onSettled: () => refreshListData(queryClient, user?.id ?? ""),
  });

  return (
    <form
      className="new-list-form"
      onSubmit={(event) => {
        event.preventDefault();

        if (trimmed && !create.isPending) {
          create.mutate(trimmed);
        }
      }}
    >
      <div className="new-list-row">
        <input
          type="text"
          value={name}
          maxLength={80}
          placeholder="New list"
          aria-label="New list name"
          autoFocus={autoFocus}
          onChange={(event) => {
            setName(event.target.value);
            create.reset();
          }}
        />
        <button type="submit" className="btn small" disabled={!trimmed || create.isPending}>
          {create.isPending ? "Saving…" : submitLabel}
        </button>
      </div>
      {create.isError && (
        <p className="field-error" role="alert">
          {create.error.message}
        </p>
      )}
    </form>
  );
}
