
```mermaid
graph TD
    A[Developer pushes code to Git Repository] --> B{CI Server e.g., GitHub Actions};
    B --> C[1. Run Unit & Integration Tests];
    C -->|Tests Pass| D[2. Build Docker Image];
    D --> E[3. Push Image to Container Registry];
    E --> F{Deploy to Staging Environment};
    F --> G[4. Run End-to-End Tests];
    G -->|Tests Pass & Manual Approval| H[5. Deploy to Production];
```