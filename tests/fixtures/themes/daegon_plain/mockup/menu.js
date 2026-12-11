// Sample menu for the mockup: DAEGON Control's real sections, with real service, workflow and function names.
// Counts and states are sample values. In the real app this tree comes from the plug list and the blueprint.
// A node has: label, meta (right-hand words), state (fine | waiting | trouble), children (a submenu),
// facts (label/value pairs), lines (log lines), actions (buttons: label, runs, danger).

const service = (name, state, meta, extra = {}) => ({
  label: name, meta, state,
  facts: [["state", meta], ["image", "daegon_services:latest"], ["kind", "service, ours"], ...(extra.facts || [])],
  actions: [{ label: "logs", runs: `daegon logs ${name}` }, { label: "restart", runs: `run_services.sh ${name}` },
            { label: "stop", runs: `daegon stop ${name}`, danger: true }],
});

const workflow = (name, meta, state = "fine") => ({
  label: name, meta, state,
  facts: [["state", meta], ["file", `workflows/added/${name}.daegon`]],
  actions: [{ label: "run", runs: `workflow ${name}` }, { label: "source", runs: `show ${name}.daegon` },
            { label: "stop", runs: `daegon stop ${name}`, danger: true }],
});

const MENU = {
  label: "daegon",
  children: [
    { label: "stack", meta: "up", state: "fine",
      facts: [["state", "up, 13 containers"], ["ports", "0.0.0.0 (reachable)"], ["gateway", "system, 127.0.0.1:47820"]],
      actions: [{ label: "status", runs: "daegon stack status" }, { label: "up", runs: "daegon up (system gateway)" },
                { label: "down", runs: "daegon down", danger: true }] },
    { label: "machines", meta: "1 connected",
      children: [{ label: "stack-01", meta: "this computer", state: "fine",
                   facts: [["memory", "21.4 of 31.2 GB free"], ["disk", "1.1 of 3.6 TB free"], ["gpu", "1.9 of 12.2 GB free"]],
                   actions: [{ label: "room", runs: "daegon machines" }] }] },
    { gap: true },
    { label: "services", meta: "18 running",
      children: [
        service("assistant_core", "fine", "running"), service("mind_core", "fine", "running"),
        service("llm_core", "fine", "running"), service("workflow_core", "fine", "running"),
        service("notes_core", "fine", "running"), service("tasks_core", "fine", "running"),
        service("claude_desk", "fine", "running"), service("moto_door", "fine", "running"),
        service("sighting_core", "waiting", "stopped on purpose"),
      ] },
    { label: "workflows", meta: "44 listening",
      children: [
        workflow("add_note", "listening"), workflow("list_notes", "listening"), workflow("add_task", "listening"),
        workflow("time_now", "listening"), workflow("dev_health", "listening"), workflow("moto_trip_plan", "listening"),
        workflow("error_to_sighting", "its service is stopped", "trouble"),
      ] },
    { label: "functions", meta: "3 deployed",
      children: [
        { label: "clock_utility", meta: "deployed", state: "fine", facts: [["called as", "skill://utility/clock"]],
          actions: [{ label: "logs", runs: "function logs clock_utility" }, { label: "remove", runs: "daegon functions remove clock_utility", danger: true }] },
        { label: "route_weather_moto", meta: "deployed", state: "fine", facts: [["called as", "skill://moto/route_weather"]],
          actions: [{ label: "logs", runs: "function logs route_weather_moto" }] },
        { label: "add skills", meta: "choose from the store",
          actions: [{ label: "add", runs: "daegon functions add" }] },
      ] },
    { gap: true },
    { label: "containers", meta: "31",
      lines: ["broker            up 3 h", "schema_registry   up 3 h   0.0.0.0:8081", "directory         up 3 h", "notes_core        up 3 h"],
      actions: [{ label: "refresh", runs: "daegon ps" }] },
    { label: "logs", meta: "gateway",
      lines: ["17:24:03 up by DAEGON Control", "17:24:41 started notes_core again (it stopped)", "17:25:10 signed in: user"],
      actions: [{ label: "follow", runs: "journalctl -u daegon-gateway -f" }, { label: "errors", runs: "daegon errors" }] },
    { label: "registry", meta: "records",
      lines: ["daegon/system/stack", "local/notes_core", "local/tasks_core", "local/add_note"],
      actions: [{ label: "tidy", runs: "dev_registry_tidy", danger: true }] },
    { label: "secrets", meta: "vault", facts: [["vault", "openbao, this machine only"], ["entries", "6"]],
      actions: [{ label: "add", runs: "daegon secrets add" }] },
    { label: "settings", meta: "daegon.env", facts: [["publish", "all"], ["home", "~/.local/share/daegon/home"]],
      actions: [{ label: "edit", runs: "daegon settings" }] },
  ],
};
const STATUS = "stack-01  ·  stack up  ·  17:24";
