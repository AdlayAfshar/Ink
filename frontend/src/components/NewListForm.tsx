import { useId, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { ApiError } from "../api/client";
import { createList, refreshListData, type WordList } from "../api/lists";
import { useAuth } from "../auth/useAuth";

type NewListFormProps = {
  // Runs right after the list is created, before the data refreshes, such as
  // adding words to the new list.
  afterCreate?: (list: WordList) => Promise<unknown>;
  placeholder?: string;
  autoFocus?: boolean;
};

/** The "New list" field at the bottom of the list pickers. */
export function NewListForm({
  afterCreate,
  placeholder = "Create a list",
  autoFocus = false,
}: NewListFormProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const inputId = useId();
  const [name, setName] = useState("");
  const trimmed = name.trim();

  const create = useMutation({
    mutationFn: async (listName: string) => {
      const list = await createList(listName);
      await afterCreate?.(list);
      return list;
    },
    onSuccess: () => setName(""),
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
      <label htmlFor={inputId} className="new-list-label">
        New list
      </label>
      <input
        id={inputId}
        type="text"
        value={name}
        maxLength={80}
        placeholder={placeholder}
        autoComplete="off"
        autoFocus={autoFocus}
        className={create.isError ? "has-error" : undefined}
        onChange={(event) => {
          setName(event.target.value);
          create.reset();
        }}
      />
      {create.isError && (
        <p className="new-list-error" role="alert">
          {create.error instanceof ApiError && create.error.status === 409
            ? "This list already exists."
            : create.error.message}
        </p>
      )}
      <button type="submit" className="menu-action" disabled={!trimmed || create.isPending}>
        {create.isPending ? "Creating…" : "＋ Create new list"}
      </button>
    </form>
  );
}
