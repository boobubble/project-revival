import manifest from "./installation-package/manifest.json";
export const installationPackage = manifest;
// Only server-side imports load these fixed SQL artifacts; they are never public downloads in the app.
export const migrationFiles = {
  "0001_tables": () => import("./installation-package/0001_tables.sql?raw"),
  "0002_functions": () => import("./installation-package/0002_functions.sql?raw"),
  "0003_constraints_security": () =>
    import("./installation-package/0003_constraints_security.sql?raw"),
  "0004_customer_binding": () => import("./installation-package/0004_customer_binding.sql?raw"),
};
