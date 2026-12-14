import pytest

from backend.app.modules.dictionary.schemas import DictionaryEntry


@pytest.mark.parametrize(
    "audio_url",
    ["", "   ", "/media/word.mp3", "word.mp3", "ftp://audio.test/word.mp3", None],
)
def test_unusable_audio_url_becomes_none(audio_url):
    entry = DictionaryEntry(word="word", audio_url=audio_url)

    assert entry.audio_url is None


def test_absolute_audio_url_is_kept():
    entry = DictionaryEntry(word="word", audio_url=" https://audio.test/word.mp3 ")

    assert entry.audio_url == "https://audio.test/word.mp3"
