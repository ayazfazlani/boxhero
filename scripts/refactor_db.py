"""Refactor db.prepare(...).get/all/run calls to async helper functions.

This script walks the project source directories (app, lib, scripts, tests)
and performs the following transformations on `*.ts` files:

1. Replace `db.prepare(SQL).get(params)`   -> `await get(SQL, params)`
2. Replace `db.prepare(SQL).all(params)`  -> `await all(SQL, params)`
3. Replace `db.prepare(SQL).run(params)`  -> `await run(SQL, params)`
4. Ensure the file imports `{ get, all, run, transaction }` from
   `@/lib/db`.
5. If a function contains `await` but is not declared `async`,
   add the `async` keyword. Handles regular `function` syntax and
   arrow functions assigned to `const`.

The script prints a summary of modified files and which functions were
made async.
"""

import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SOURCE_DIRS = ["app", "lib", "scripts", "tests"]

# Regex patterns for the three db.prepare replacements
GET_PATTERN = re.compile(r"db\.prepare\((?P<sql>[^)]+)\)\.get\((?P<params>[^)]*)\)")
ALL_PATTERN = re.compile(r"db\.prepare\((?P<sql>[^)]+)\)\.all\((?P<params>[^)]*)\)")
RUN_PATTERN = re.compile(r"db\.prepare\((?P<sql>[^)]+)\)\.run\((?P<params>[^)]*)\)")

IMPORT_REGEX = re.compile(r"import\s*\{([^}]*)\}\s*from\s*['\"]@/lib/db['\"]")

# Function definition patterns
FUNC_DEF_REGEX = re.compile(r"^(?P<prefix>\s*(export\s+)?)(function)\s+(?P<name>\w+)\s*\(")
ARROW_FUNC_REGEX = re.compile(r"^(?P<prefix>\s*const\s+\w+\s*=\s*)\((?P<args>[^)]*)\)\s*=>\s*{")

changed_files = []
asyncified_functions = []

def process_file(path: str):
    with open(path, "r", encoding="utf-8") as f:
        content = f.read()

    original = content
    # 1-3 replacements
    content = GET_PATTERN.sub(r"await get(\g<sql>, \g<params>)", content)
    content = ALL_PATTERN.sub(r"await all(\g<sql>, \g<params>)", content)
    content = RUN_PATTERN.sub(r"await run(\g<sql>, \g<params>)", content)

    # Ensure import line includes needed helpers
    import_match = IMPORT_REGEX.search(content)
    needed = {"get", "all", "run", "transaction"}
    if import_match:
        existing = {s.strip() for s in import_match.group(1).split(",") if s.strip()}
        missing = needed - existing
        if missing:
            new_import = ", ".join(sorted(existing | missing))
            content = IMPORT_REGEX.sub(f"import {{ {new_import} }} from '@/lib/db'", content)
    else:
        # prepend import after any shebang or top comment block
        content = f"import {{ get, all, run, transaction }} from '@/lib/db';\n" + content

    # Add async to functions containing await but lacking it
    lines = content.splitlines(keepends=True)
    inside_func = False
    func_start_idx = None
    has_await = False
    is_async = False
    func_name = None
    for i, line in enumerate(lines):
        func_match = FUNC_DEF_REGEX.search(line)
        arrow_match = ARROW_FUNC_REGEX.search(line)
        if func_match:
            inside_func = True
            func_start_idx = i
            func_name = func_match.group('name')
            is_async = "async" in line
            has_await = False
            continue
        if arrow_match:
            inside_func = True
            func_start_idx = i
            func_name = None
            is_async = "async" in line
            has_await = False
            continue
        if inside_func:
            if "await " in line:
                has_await = True
            if line.strip().startswith('}'):
                if has_await and not is_async:
                    start_line = lines[func_start_idx]
                    if func_match:
                        new_line = re.sub(r"function", "async function", start_line)
                    else:
                        new_line = re.sub(r"=\s*\(", "= async (", start_line)
                    lines[func_start_idx] = new_line
                    asyncified_functions.append((path, func_name or "<arrow>"))
                inside_func = False
    content = "".join(lines)

    if content != original:
        with open(path, "w", encoding="utf-8") as f:
            f.write(content)
        changed_files.append(path)

def main():
    for sub in SOURCE_DIRS:
        dir_path = os.path.join(ROOT, sub)
        for root, _, files in os.walk(dir_path):
            for name in files:
                if name.endswith('.ts'):
                    process_file(os.path.join(root, name))
    print("--- Modified files ---")
    for f in changed_files:
        print(f)
    print("--- Functions made async ---")
    for f, func in asyncified_functions:
        print(f"{f}: {func}")

if __name__ == "__main__":
    main()
