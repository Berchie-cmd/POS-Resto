# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

## Multi-branch demo

The POS demo includes Branch 1 and Branch 2. Employee POS data is scoped to the branch selected at sign-in; managers can view reports, order history, and inventory for that selected branch; owners can compare sales and history across both branches and switch the active branch for POS and inventory work. Branch inventories are stored separately, and orders are tagged with their branch.

This is a browser-only demo, not production access control: sign-in details are not authenticated, role checks run in the client, and localStorage does not sync data between devices. Use server-side authentication and authorization with a shared database before relying on this for real staff or multi-location operations.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
