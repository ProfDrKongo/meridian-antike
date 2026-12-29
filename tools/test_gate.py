"""Run unittest modules independently of optional integrations. Use python -m tools.test_gate."""
import importlib
import json
import sys
import traceback
import unittest
from pathlib import Path


def main():
    optional = ("httpx", "fastapi", "fastapi.testclient", "pytest", "PIL")
    missing = []
    errors = []
    blocked = {}
    suite = unittest.TestSuite()
    for name in optional:
        try:
            importlib.import_module(name)
        except ModuleNotFoundError as exc:
            if exc.name in optional:
                missing.append(exc.name)
                continue
            errors.append(name)
            traceback.print_exc()
        except Exception:
            errors.append(name)
            traceback.print_exc()

    for path in sorted(Path("tests").glob("test*.py")):
        module = "tests." + path.stem
        try:
            tests = importlib.import_module(module)
            suite.addTests(unittest.defaultTestLoader.loadTestsFromModule(tests))
        except ModuleNotFoundError as exc:
            if exc.name in missing:
                blocked[module] = exc.name
                continue
            errors.append(module)
            traceback.print_exc()
        except Exception:
            errors.append(module)
            traceback.print_exc()

    result = unittest.TextTestRunner().run(suite)
    print(json.dumps(dict(python=sys.version.split()[0], interpreter=sys.executable,
                          missing=sorted(set(missing)), blocked=blocked, import_errors=errors,
                          executed=result.testsRun, skipped=result.skipped,
                          errors=len(result.errors), failures=len(result.failures)), indent=2))
    if errors or not result.wasSuccessful() or not result.testsRun:
        return 1
    return 2 if blocked or result.skipped else 0


if __name__ == "__main__":
    sys.exit(main())
