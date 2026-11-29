"""Present source titles without shouting while preserving existing sentence case."""

import re


def display_title(value):
    parts = re.split(r"(\s*:\s*(?:-\s*)?|\s+[-–—]\s+)", " ".join(value.split()))
    for index in range(0, len(parts), 2):
        text = parts[index]
        letters = [letter for letter in text if letter.isupper() or letter.islower()]
        if len(letters) >= 5 and sum(letter.isupper() for letter in letters) >= len(letters) * 0.85:
            parts[index] = text.lower()
    title = "".join(parts)
    title = re.sub(r"\blot\s+n[°º]\s*(?=\d)", "Lot n° ", title, flags=re.IGNORECASE)
    return title[:1].upper() + title[1:]
