# Data Tools

## Overview

Use Data Tools to check a table before you import it into another program.
Open a file on the selected host or paste UTF-8 text. You can inspect the
original, preview a conversion and save a new copy. The original stays intact.

## Features

- Detect CSV, JSON, XML and YAML. Review encoding, field types, row counts,
  warnings and the location of parsing errors.
- Search a sample of the original cells. Filter and sort rows, rename a field
  and choose which columns to keep and in what order.
- Get statistics across all matching rows, including exact decimal sums.
- Review a converted copy that the host has read back, approve a save and
  check the receipt.
- Work in the native view in English or Simplified Chinese, or use local Chat.

## Getting started

1. Install Data Tools from the signed Aides catalog. Add it to an Area, enable
   **Selected data** and check the host and folder before granting access.
2. Open **Data Tools**. Choose **Paste data** and paste the example below,
   or choose a file to load a searchable sample. Pasted text stays in the
   form until you submit it. For folders with more than 200 entries, select
   a single file or use pagination in local Chat.
3. Leave **Format** on **Detect** or specify a format and CSV separator.
   Choose **Inspect pasted text** or **Inspect file**. Check the counts,
   types and warnings. An error line or column of zero means the location
   is unknown. Open **Warnings and limits** for help.

### Inspect a file in Chat

With a local model and a separate Chat grant, choose **Inspect and convert data**
and ask “Inspect Scores.csv and show only the id and score columns.” The
read-only table shows the detected format, counts, warnings and a sample
from those columns. A count of zero means no rows matched a valid query.
`previewTruncated` means the host shortened the sample. Chat can further
limit the number of cells shown. A partial sample cannot establish the
contents of the remaining rows.

The file sample is temporary on the requesting device. It disappears on
expiry or loss of access. Opening the card does not rerun the inspection,
convert data or save a copy. Open Data Tools with a valid view grant to
review a new conversion. Saving still requires separate approval.

## Examples

Try this CSV table.

~~~csv
id,score,group
01,9,A
02,10,B
03,25,A
~~~

In local Chat, select **Inspect and convert data**, paste the same CSV into
your message and ask “Check this CSV and report the field types and any
errors.” Then try “Keep scores of at least 10, highest first. Show only id
and score and preview a JSON copy.”

To do this in the view, select **Exact decimals**, filter `score` with
**At least** and `10`, sort `score` in descending order and enter `id,score`
as the columns. Enter a new filename such as `Scores.json`. Choose
**Preview text conversion** for pasted data or **Preview file conversion**
for a file. Check that the preview contains IDs `03` and `02` in that order.
CSV values remain strings.
The row for `01` and the `group` field are excluded.

Clear values to remove a step. Hiding the controls keeps the settings.
Use text comparisons for identifiers and numeric comparisons for decimals.
Use final field names when choosing columns after a rename.

### Save and verify

Check the destination, filename, row count, omitted fields and warnings.
A preview saves nothing. Choose **Confirm preview and request Save As…**
only if you want the new file. Changing the form invalidates the preview.
If a name is taken, choose a fresh filename and preview again.

Verify that the receipt shows `ok`. For a pending, interrupted or unknown
write, enter the approval ID under **Check a past save** and choose
**Check receipt** before considering a retry. To verify the saved contents
independently, grant read access to the new file and inspect it.

## Requirements

Version 1.1.0 requires Aides 0.8.3 or later with `chatSummary` v1,
`file` v1, `format` v1 and the `data` profile. Chat requires a local model. No separate account or
network service is needed. If access is revoked, the source changes or the
host is offline or incompatible, stop and resolve the issue before selecting
the source again on the intended host.

### Supported data and limits

- Use flat UTF-8 records with the same unique fields. An input BOM is reported
  and removed. Files and output are limited to 4 MiB each, a pasted request to
  512 KiB including JSON overhead. The maximum is 10,000 rows, 64 fields and
  50,000 cells. Individual values are limited to 65,536 bytes, field names to
  128 bytes. The original sample shows at most 100 rows and 500 cells within a
  text budget, the output preview about 16 KiB. A truncated preview never
  replaces the full data.
- CSV requires a header. Input separators include comma, semicolon, tab and
  pipe. Blank cells are empty strings. Output uses commas, converts scalars to
  text and refuses null. Formula-like prefixes, including leading `=`, `+`, `-`,
  `@` and full-width variants, tabs or newlines receive a leading apostrophe,
  including in headers and negative numbers. Check the preview before importing
  a copy into another program.
- JSON accepts one object or an array of records. YAML accepts a flat block
  mapping or a sequence of mappings with two-space continuation indentation.
  Preserve codes and timestamps as quoted strings. Outputs are lists. XML
  accepts a root with same-named records and flat child fields. Export uses a
  typed records envelope and replaces original wrapper names.
- Duplicate keys, nested arrays, unsupported XML attributes or mixed content,
  external entities, YAML tags, anchors and aliases are rejected. Choose a
  representable format or correct the source before retrying. No implicit
  flattening, script execution or network access.
- Statistics cover all matching rows. Empty and distinct counts include empty
  strings and null. Decimal range and sum require nonempty values with decimal
  spelling at most 128 bytes and an exponent from −128 to 128.

## Permissions

- Grant list and read access for the chosen input so the host can show files
  and inspect a table. The host manages these grants and the file references.
  Local Chat needs separate authorization. It cannot reuse references from
  the view. A binding never grants cloud sharing.
- Creating a new copy requires separate create access to the output directory
  and host approval. The host keeps approval records. Data Tools cannot
  overwrite or delete files. It requests no automatic export, background
  reader, automation or widget.
- Removing Data Tools leaves originals and exported copies on disk. Temporary
  working copies expire and must be recreated after restart. This version
  creates no private dataset and needs no data migration. Keep originals for
  rollback. Use a compatible earlier signed build only if the host allows it.

## Development

Use Node 24.12 or later and a reviewed components CLI that supports
`chatSummary` v1. Until the workflow pin supports it, use a compatible local
checkout for development by setting `AIDES_COMPONENT_CLI` to its absolute
`cli/index.mts` path. Keep this version unpublished until the pin is updated.

~~~sh
if [ -z "$AIDES_COMPONENT_CLI" ]; then
  git clone https://github.com/Aides-Project/components.git .aides-tools
  git -C .aides-tools checkout --detach "$(awk -F@ '/uses: Aides-Project/{print $2}' .github/workflows/check.yml)"
  export AIDES_COMPONENT_CLI="$PWD/.aides-tools/cli/index.mts"
fi
for check in inspect validate locales test
do
  node "$AIDES_COMPONENT_CLI" "$check" component || exit 1
done
for suite in test/fixtures/contracts*.json
do
  node "$AIDES_COMPONENT_CLI" test component "$suite" || exit 1
done
node --test test/*.test.mjs
node "$AIDES_COMPONENT_CLI" package component dist
node "$AIDES_COMPONENT_CLI" verify dist/*.zip dist/*.sha256
~~~

Set `AIDES_FORMAT_RUNNER` to the absolute path of a trusted development
`AidesFormatRunner` with the data profile to exercise the parser against
synthetic data. Its protocol is for isolated tests only. Package tests never
grant access to real files.

English is the source and fallback for the interface. Simplified Chinese is
included. Keep option values, schema keys and file names unchanged when adding
translations. Test each view state with an isolated AidesDesktop debug
executable.

~~~sh
"$AIDES_DESKTOP" --component-preview "$PWD/component/views/table.json" --fixture "$PWD/test/fixtures/preview.json" --state normal --component-language zh-Hans
~~~

## Contributing

Follow the [contribution guide](CONTRIBUTING.md) and [development checklist](AGENTS.md).
Use synthetic tables in regression tests and record changes in the
[changelog](CHANGELOG.md). Production installs use only the signed Aides
catalog. Official GitHub Releases provide release notes and subscriptions.

## License

[MIT](LICENSE). Retain the copyright and permission notice in copies.
