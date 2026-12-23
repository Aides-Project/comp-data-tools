# Data Tools

Inspect a selected file or paste a UTF-8 table. Aides 0.8.0 or later needs host capabilities file v1 and format v1 with the data profile. Enable Selected data in an Area on the intended device. Grant list and read for the chosen input. In local Chat select Inspect and convert data, then ask “Check this CSV and report the field types and any errors.” A binding never grants cloud sharing.

## Development

Use Node 24.12 or later and the CLI from the components revision pinned in the workflows.

~~~sh
git clone https://github.com/Aides-Project/components.git .aides-tools
git -C .aides-tools checkout --detach "$(awk -F@ '/uses: Aides-Project/{print $2}' .github/workflows/check.yml)"
export AIDES_COMPONENT_CLI="$PWD/.aides-tools/cli/index.mts"
for check in inspect validate locales test
do
  node "$AIDES_COMPONENT_CLI" "$check" component || exit 1
done
node "$AIDES_COMPONENT_CLI" test component test/fixtures/contracts.json
node --test test/*.test.mjs
node "$AIDES_COMPONENT_CLI" package component dist
node "$AIDES_COMPONENT_CLI" verify dist/*.zip dist/*.sha256
~~~

Set AIDES_FORMAT_RUNNER to the absolute path of a trusted development AidesFormatRunner with the data profile to exercise the parser against synthetic data. Its protocol is for isolated tests only. Package tests never grant access to real files. Production uses the official signed catalog exclusively.

## Inspect and export

1. Open Data Tools and verify the host. Choose a file or paste a table. Selecting a file loads its detected cells into a searchable table. For a folder with more than 200 entries, select a single file or use Chat pagination. Pasted text stays in the form until submitted.
2. Choose automatic detection or specify the input format and CSV delimiter. Inspect the intended source. Review its encoding, counts, field types, data sample and any error location. A zero line or column means unknown. Open Warnings and limits for help.
3. Optionally filter, sort, rename a field and choose the final columns in order. Clear values to remove a step. Hiding the controls keeps the settings. Use text comparisons for identifiers and numeric comparisons for exact decimals. Statistics cover all matching rows. Empty and distinct counts include empty strings and null. Decimal range and sum require nonempty values with decimal spelling at most 128 bytes and an exponent from −128 to 128.
4. Enter a new leaf name with the desired extension and preview the corresponding source. The host rereads the converted bytes before returning a working copy. Review the output and all losses before choosing Save As. This requires separate create access on the chosen output directory and host approval. Changing the form invalidates the preview.
5. Verify that the receipt shows ok. Check the approval ID for a pending or unknown write before trying anything else. Never retry automatically. On a name conflict, choose a fresh name and preview again. To independently verify a saved copy, grant it read access and inspect it. On revocation, a changed source, offline host or unsupported version, stop and reselect on the intended host after resolving the issue.

Local Chat example: “Keep scores of at least 10, highest first. Show only id and score and preview a JSON copy.” Inspect the counts and warnings before consenting to a save. In the view, use Exact decimals, filter score with At least and value 10, sort score descending, keep id,score and name the output Scores.json.

## Supported data and limits

- Use flat UTF-8 records with the same unique fields. An input BOM is reported and removed. Files and output are limited to 4 MiB each, a pasted request to 512 KiB including JSON overhead. Maximum 10,000 rows, 64 fields and 50,000 cells. Individual values are limited to 65,536 bytes, field names to 128 bytes. The original sample shows at most 100 rows and 500 cells within a text budget, the output preview about 16 KiB. A truncated preview never replaces the full data.
- CSV requires a header. Input separators include comma, semicolon, tab and pipe. Blank cells are empty strings. Output uses commas, converts scalars to text and refuses null. Formula-like prefixes, including leading =, +, -, @ and full-width variants, tabs or newlines receive a leading apostrophe, including in headers and negative numbers. Check the preview before importing a copy into another program.
- JSON accepts one object or an array of records. YAML accepts a flat block mapping or a sequence of mappings with two-space continuation indentation. Preserve codes and timestamps as quoted strings. Outputs are lists. XML accepts a root with same-named records and flat child fields. Export uses a typed records envelope and replaces original wrapper names.
- Duplicate keys, nested arrays, unsupported XML attributes or mixed content, external entities, YAML tags, anchors and aliases are rejected. Choose a representable format or correct the source before retrying. No implicit flattening, script execution or network access.

## Permissions and retention

The host owns the selected input and output grants, scoped handles and approval records. Local Chat requires its own authorization. The native view and Chat cannot exchange handles. No automatic export, overwrite, delete, automation, background reader, account, network service or widget is requested. Removing the component leaves original files and exported copies on disk. Working copies are temporary and must be recreated after expiry or restart. This first version creates no private dataset and requires no data migration. Keep originals for rollback. Use a compatible earlier signed build only when the host authorizes it.

UI messages use English as the source and fallback. Simplified Chinese is included. Keep option values, schema keys and file names unchanged when adding translations. Test each view state with an isolated AidesDesktop debug executable.

~~~sh
"$AIDES_DESKTOP" --component-preview "$PWD/component/views/table.json" --fixture "$PWD/test/fixtures/preview.json" --state normal --component-language zh-Hans
~~~
