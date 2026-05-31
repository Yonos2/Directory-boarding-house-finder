```mermaid
graph TD
    subgraph Client_Side ["Client Side (Frontend)"]
        Browser["Web Browser"]
        Leaflet["Leaflet.js Map Interface"]
    end

    subgraph Server_Side ["Server Side (Backend API)"]
        LB["Load Balancer / Web Server"]
        API["RESTful API Gateway"]
        Auth["Auth Service (JWT)"]
        BH_Service["Boarding House Service"]
        Search_Service["Search & Filter Service"]
    end

    subgraph Database_Layer ["Data Layer"]
        DB[("Relational Database")]
        FileStore["File Storage (Images)"]
    end

    Browser -->|HTTP/HTTPS| LB
    LB --> API
    API -->|Login/Signup| Auth
    API -->|CRUD Listings| BH_Service
    API -->|Query| Search_Service
    
    BH_Service --> DB
    Search_Service --> DB
    BH_Service -->|Upload/Retrieve| FileStore
    
    Browser -.->|Map Tiles| OSM["OpenStreetMap Servers"]

```