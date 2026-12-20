const command = process.argv[2] ?? "help";

if (command === "sync") {
  console.log("[data-sync] PoB2 data sync pipeline will be implemented in S1.2.");
} else if (command === "validate-curated") {
  console.log("[data-sync] Curated YAML validation will be implemented in S1.3.");
} else {
  console.log("Usage: tsx src/index.ts <sync|validate-curated>");
}
