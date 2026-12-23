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
