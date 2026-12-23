# Engineering decisions

- Keep the React/Vite application and Express modular monolith. Evolve the existing Prisma schema against PostgreSQL and carry demo fixtures forward.
- Preserve stable editor and browser workflows as features move to APIs. Remove simulated success states when replacing their underlying workflows.
- Use a source-controlled OpenAPI contract. Treat the initial contract as a baseline inventory until live behavior and security requirements are implemented.
- Require independent demo and live databases and provider configurations. Provisioning and deployment require access to the respective service.
