# Structured learning · reading tools

Local-first reading. A clean text layer is read locally, exactly and for free. A cloud parser is for scans and broken layouts. (an-2.11)

## The copy's provenance, before reading

- Hash the source (`shasum -a 256`) and record the hash where every later check can compare against it.
- Inspect the metadata (`pdfinfo`): producer, page count, creation tool.
- Search the text layer for distribution watermarks or link text that a publisher edition would not carry.

If the copy looks unofficial, record the finding (S1 on *AI Native*). The operator decides whether to keep using it. Either way, everything derived stays private. (an-0.7)

## Local commands

| Need | Command |
| --- | --- |
| Text of a page range, keeping columns | `pdftotext -layout -f N -l M source.pdf out.txt` |
| One file per page, for page-anchored checks | loop `pdftotext -f p -l p` over the range |
| A page render to look at, or to measure | `pdftoppm -r 200 -f N -l N -png source.pdf page` |
| Embedded images, byte-exact | `pdfimages -list` then `pdfimages -all -f N -l N source.pdf fig` |
| Printed numbers in a figure | `tesseract fig.png out` |
| Fingerprints | `shasum -a 256 <files>` |

**Page-anchored quotation check.**
1. For every quotation in a dossier that carries "(p. N" just after it, normalize whitespace and dashes.
2. Search for the quotation in page N's text, allowing one page either side.
3. Report N of N found.
4. Treat a miss as an error until it is explained: a text-layer artifact, or our own paraphrase set inside quotation marks.

**Measuring a chart.**
1. Render at 200 dpi or more and convert to grayscale.
2. Locate the axes and gridlines, then the plotted marks: threshold, erode, find the blobs.
3. Map pixel positions to axis values, and compare them with the printed labels.

**Link and anchor check.** Resolve every relative link and `#anchor` in the schematic. Use a GitHub-style slug for headings: lower-case, strip everything except word characters, spaces and hyphens, then turn spaces into hyphens.

## Cloud parsing (only when local reading fails)

- **Use only with a finite approval** for a stated scope, and no automatic retries.
- **Verify the returned page count and coverage** against the request.
- **Check representative passages and every figure against the page.** A generated figure description is never data.
- **Record provider-reported usage exactly;** absent usage stays unreported.

## Delegated readers (when the operator allows them)

Use fresh readers for bounded searches, for example a search for the author's own answer to a set of gaps.

- **Scope:** give each reader the entries and the pages, read-only, with no web access.
- **Returns:** pages read, search terms, verbatim quotations and an assessment.
- **Then verify every quotation** against the page's text layer, allowing one page either side. On *AI Native*, 81 of 81 were verbatim.
- **Readers advise; the synthesis owner decides,** recording accepted, modified or rejected, with reasons. On *AI Native*, three reader proposals were overruled.
- **A reader's process breach is disclosed and checked** against backups before anything is written.

(an-pt1.1)
