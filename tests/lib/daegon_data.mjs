// What this machine has of DAEGON, for the suites that need it. A machine without DAEGON (a GitHub runner, a
// designer's laptop) has no plug list (Survey makes it from DAEGON's folders) and no command catalog (the mock gateway
// shapes its answers from it); those suites are then SKIPPED with this reason, never failed. Nothing of DAEGON's own
// (its command catalog, the names of the services on this machine) is ever copied into the repo to fake it.
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
export const PLUG_LIST = join(REPO, "build", "survey", "output", "daegon_plugs.yaml");
const CATALOG = join(homedir(), ".cache", "daegon", "commands");

// null when the plug list is here, else why not
export const noPlugList = () => existsSync(PLUG_LIST) ? null : "no plug list on this machine (Survey makes it where DAEGON is installed)";

// null when DAEGON's command catalog is cached here (Survey and the mock gateway read it), else why not
export const noCatalog = () => existsSync(CATALOG) && readdirSync(CATALOG).some((f) => f.endsWith(".json")) ? null
  : "no DAEGON command catalog on this machine (Survey and the mock gateway read it)";

// null when the mock gateway can run here, else why not
export const noMock = () => noPlugList() || noCatalog();
