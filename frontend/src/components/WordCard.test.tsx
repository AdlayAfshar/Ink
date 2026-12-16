import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { DictionaryEntry } from "../api/dictionary";
import { WordCard } from "./WordCard";

// A small, fake search result. Each test copies it and changes only the
// fields it cares about, so the test shows what makes it different.
const entry: DictionaryEntry = {
  word: "serene",
  phonetic: "/səˈriːn/",
  audio_url: "https://audio.example.com/serene.mp3",
  user_word_id: null,
  definitions: [
    {
      id: "1",
      part_of_speech: "adjective",
      definition: "Calm, peaceful and untroubled.",
      example: "Her face was serene.",
      synonyms: ["calm"],
      antonyms: ["agitated"],
    },
    {
      id: "2",
      part_of_speech: "noun",
      definition: "A clear, calm expanse of sky or sea.",
      example: null,
      synonyms: [],
      antonyms: [],
    },
  ],
};

describe("WordCard", () => {
  it("shows the word, its phonetic spelling and its definitions", () => {
    render(<WordCard entry={entry} star={null} notes={null} />);

    // The word is the card's <h2>, so find it as a heading.
    expect(screen.getByRole("heading", { name: "serene" })).toBeInTheDocument();
    expect(screen.getByText("/səˈriːn/")).toBeInTheDocument();
    expect(screen.getByText("Calm, peaceful and untroubled.")).toBeInTheDocument();
    expect(screen.getByText("A clear, calm expanse of sky or sea.")).toBeInTheDocument();
    expect(screen.getByText("Her face was serene.", { selector: ".meaning-example" })).toBeInTheDocument();
  });

  it("shows a play button when the word has audio", () => {
    render(<WordCard entry={entry} star={null} notes={null} />);

    expect(
      screen.getByRole("button", { name: "Play pronunciation of serene" }),
    ).toBeInTheDocument();
  });

  it("hides the play button when audio_url is null", () => {
    render(<WordCard entry={{ ...entry, audio_url: null }} star={null} notes={null} />);

    // queryBy returns null instead of throwing when nothing matches, so it is
    // the right query for checking that something is NOT on the page.
    expect(
      screen.queryByRole("button", { name: /play pronunciation/i }),
    ).not.toBeInTheDocument();
  });
});
