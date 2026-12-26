# ShopMate AI

**A multimodal shopping assistant for product discovery, comparison and budget planning.**

[Try the demo](#try-the-demo) · [Architecture](#architecture) · [Shopping workflow](#shopping-workflow) · [Run locally](#run-locally) · [API](#api) · [Development and tests](#development-and-tests)

<p align="center">
  <a href="docs/desktop.png"><img src="docs/desktop.png" alt="ShopMate shopping assistant on desktop" width="75%"></a>
  <a href="docs/mobile.png"><img src="docs/mobile.png" alt="ShopMate on mobile with budget and category filters" width="21%"></a>
</p>

## Project abstract

ShopMate AI helps shoppers turn a request like “Build a home office for ₹80,000” into a list of products they can afford. Shoppers can revise the budget, exclude equipment they own and compare alternatives without starting a new conversation.

The application pairs a React interface with a Java and Spring Boot backend. Spring AI gives a language model access to catalog tools. Hybrid retrieval combines keyword and semantic matches, while Java validates product IDs and calculates prices from the inventory database. The same shopping flow also runs in catalog mode without a model or API key.

## Features

| Capability | How it works |
| --- | --- |
| Conversational search | Ask for accessories under ₹2,000, then refer to “the second one” without repeating its name. |
| Budget planning | Build a bundle of up to six products, exclude items you own and compare the total with a lower-cost alternative through the API. |
| Retrieval-augmented generation (RAG) | Combine keyword matches with Ollama embeddings and pgvector similarity search to supply relevant catalog records to the chat model. |
| Multilingual chat and voice | Choose English, Hindi or Tamil replies and dictate questions with Sarvam speech recognition. |
| Visual search | Send a photo to the vision API to find up to three matching products in stock. |
| External integrations | Connect an MCP client to search the catalog and inspect product details over Streamable HTTP. |

## Try the demo

[Start ShopMate locally](#run-locally) in catalog mode. Clear the budget and category filters, then send both messages in the same chat using the sample inventory.

| You ask | ShopMate returns |
| --- | --- |
| “I have ₹80,000. Build a work from home setup for software development.” | Laptop, monitor, mouse, keyboard, headphones and external HDD for **₹76,798**. |
| “Remove the monitor and make it ₹60,000” | Laptop, mouse, keyboard and USB drive for **₹58,898**, leaving **₹1,102**. |

The second request changes two constraints at once. Removing the ₹12,000 monitor alone leaves a ₹64,798 setup, so the planner also drops the headphones and switches to a USB drive. The API includes the remaining budget and a lower-cost alternative when available.

A second example tests an exact price boundary. Ask “Headphones under ₹1,999” and then “Headphones up to ₹1,999”. Only the second request includes the ₹1,999 headphones.

### Shopping in the browser

- Press **Ctrl+K** or **Cmd+K** to start a chat. Use **Enter** to send and **Shift+Enter** for a new line.
- Filter by price or category, save products with the heart button, and compare two or three items side by side. Select **Ask ShopMate** for a recommendation.
- Choose English, Hindi or Tamil for replies. Catalog mode recognizes mostly English search terms. With Sarvam configured, record up to 27 seconds of speech and review the transcript before sending.
- The browser stores saved products, comparisons, the local profile and up to 30 chats of 100 messages each. Clearing site data removes this history. The database holds the inventory.

ShopMate covers product discovery and comparison. Checkout and payments are outside its scope. The sample products use [illustrative artwork](ARTWORK.md).

## Architecture

The application runs as one Spring Boot service. The browser sends recent conversation history with each question. External MCP clients use the same catalog through a separate read-only interface.

```mermaid
flowchart TD
    UI["React chat"] -->|Text or audio| API["Spring Boot API"]
    API -->|Audio| Speech["Sarvam transcription"]
    Photo["Photo search client"] -->|Image| API
    API -->|Photo and product IDs| Vision["Vision model"]
    API -->|Check photo matches| Catalog["Product catalog"]
    MCP["MCP client"] -->|Search and inspect| Catalog
    API -->|Question and history| Guide["CatalogGuide"]
    Guide -->|Filter products| Catalog
    Guide -->|Optional semantic search| Vectors["Ollama and pgvector"]
    Catalog --> DB[("H2 or PostgreSQL")]
    Guide -->|Eligible products| Agent["ShoppingAgent"]
    Agent -->|Optional tool calls| Model["Spring AI chat model"]
    Model -->|Product selections| Tools["ShoppingTools"]
    Tools -->|Validated IDs| Answer["Java response builder"]
    Agent -->|Catalog fallback| Answer
    Answer -->|Setup request| Planner["BundlePlanner"]
    Planner -->|Items and totals| Result["Answer and product cards"]
    Answer -->|Search or comparison| Result
```

| Layer | Technologies |
| --- | --- |
| Web interface | React 19, Vite, Markdown rendering, Server-Sent Events |
| Application | Java 21, Spring Boot 3.5, Spring AI 1.1, Spring Data JPA |
| Model providers | Google Gemini, OpenAI, Ollama |
| Storage and retrieval | H2, PostgreSQL, pgvector, Ollama embeddings |
| Access and integration | Spring Security, JWT, MCP over Streamable HTTP |
| Build and testing | Maven Wrapper, Docker Compose, JUnit, Node.js test runner |

## Shopping workflow

1. **Capture the request.** The shopper types a question or reviews a voice transcript. The photo search API accepts an image and returns matching catalog items.
2. **Resolve context.** The server reads the budget, category, selected products and recent conversation. “Remove the monitor” refers back to the setup in the same chat.
3. **Retrieve products.** The catalog supplies eligible items. For general searches, optional vector retrieval adds matches based on meaning.
4. **Choose an action.** A configured model can inspect items, recommend products or rank priorities for a bundle. Catalog mode uses matching rules and the same pricing logic.
5. **Verify and calculate.** Java checks the model’s selections against the eligible IDs. For bundles, the planner checks stock and total cost across combinations.
6. **Return and refine.** The chat displays the answer and product cards. The API also returns structured data that clients can use to show savings, remaining budget and alternatives.

### Multi-agent system design

The multi-agent design divides shopping tasks among specialists. The running application uses one [ShoppingAgent](src/main/java/com/example/agentspringai/chat/ShoppingAgent.java) with Java tools.

| Responsibility | Multi-agent design | Implementation in this repository |
| --- | --- | --- |
| Intent and clarification | Ask about missing constraints, such as equipment the shopper already owns. | Parse budgets, filters and exclusions from the question and chat history. |
| Identity and memory | Use Google OAuth2, Redis session context and a PostgreSQL profile to recall preferences across devices. | Store chats and saved products in the browser. Accept preferences per API request and support single-owner JWT access. |
| Product research | Retrieve specifications and compare offers from authorized retailer APIs. | Search the local catalog by keyword and semantic similarity. |
| Reviews and compatibility | Summarize recurring review themes and check requirements such as laptop and monitor ports. | Compare stored product descriptions, prices and stock. |
| Planning and verification | Coordinate specialist recommendations and check their evidence against the shopper’s constraints. | Validate tool selections and calculate bundle totals from catalog prices. |
| Price alerts and feedback | Use Spring Scheduler to check target prices and incorporate explicit ratings into recommendations. | Display catalog prices, save favorites and rank results using supplied preferences. |

### Catalog search and retrieval

[CatalogGuide](src/main/java/com/example/agentspringai/chat/CatalogGuide.java) applies the shopper’s category, budget and product selections. It matches names, descriptions and aliases, and uses product IDs from recent messages to resolve follow-ups such as “Tell me about the second one.”

With PostgreSQL and pgvector enabled, [the indexer](src/main/java/com/example/agentspringai/catalog/ProductCatalogVectorIndexer.java) embeds catalog descriptions at startup. Search combines keyword rankings with up to four semantic matches using reciprocal rank fusion. It checks those IDs against eligible database rows before passing candidates to the model. If vector lookup fails, keyword search still works.

The chat API also accepts shopping preferences. In catalog mode, “Best accessories under 2000” lists the mouse first and headphones second. Adding `"preferences": "travel"` moves the headphones to the top. A request for the cheapest option skips this preference ranking.

### Recommendations and tool calling

[ShoppingAgent](src/main/java/com/example/agentspringai/chat/ShoppingAgent.java) gives the model the candidate rows, the question and up to ten previous messages. [ShoppingTools](src/main/java/com/example/agentspringai/chat/ShoppingTools.java) exposes three operations.

| Tool | Responsibility |
| --- | --- |
| `inspect_products` | Look up descriptions, prices and availability for eligible IDs. |
| `recommend_products` | Return up to four ranked products with advice or a comparison. |
| `plan_bundle` | Rank priorities for the Java bundle planner. |

The server rejects IDs outside the candidate set and filters generated advice for unsupported numbers and selected claims. It uses catalog results when the model is absent, fails, exceeds 22 seconds or returns no valid decision. Generated advice can still contain errors. Check the product cards for price and availability.

### Budget planning

[BundlePlanner](src/main/java/com/example/agentspringai/chat/BundlePlanner.java) scores combinations of up to six in-stock items using the shopper’s use case, named products and exclusions. It checks the combined cost with `BigDecimal`, breaks score ties by price and looks for a cheaper option that keeps the first item. This exhaustive search suits the small sample catalog.

The planner groups items by role. A laptop and a tablet normally compete for one device slot, just as a USB drive and an external HDD compete for one storage slot. Explicitly naming both items lets the shopper request both. A price limit in the message can tighten the budget selected in the browser.

## Run locally

Install **JDK 21 or newer** and use the Maven wrapper from the project root. The repository includes the built React app.

```powershell
git clone https://github.com/Baskaran06/ShopMate-AI.git
Set-Location ShopMate-AI
.\mvnw.cmd spring-boot:run
```

On macOS or Linux, run `./mvnw spring-boot:run` from the cloned directory. Open [ShopMate](http://127.0.0.1:8080). The default configuration uses a local H2 database and inserts ten sample products when the products table is empty.

## Configuration

The default settings live in [application.properties](src/main/resources/application.properties). For local overrides, create a gitignored `.env` in the project root with one unquoted `KEY=value` per line. Environment variables take precedence. Restart the app after changes and keep credentials out of version control.

| Option | Settings |
| --- | --- |
| Catalog only | `AI_PROVIDER=none` is the default. |
| Google Gemini | `AI_PROVIDER=google-genai` and `GOOGLE_API_KEY`. `GOOGLE_CHAT_MODEL` defaults to `gemini-flash-lite-latest`. |
| OpenAI | `AI_PROVIDER=openai` and `OPENAI_API_KEY`. `OPENAI_CHAT_MODEL` defaults to `gpt-4o-mini`. |
| Ollama | `AI_PROVIDER=ollama`. The defaults are `OLLAMA_BASE_URL=http://localhost:11434` and `OLLAMA_CHAT_MODEL=llama3.2`. Install a model with tool support. |
| Voice input | `SARVAM_API_KEY` enables transcription. Browser recording requires microphone permission and localhost or HTTPS. |
| Database | `DATABASE_URL`, `DATABASE_USERNAME` and `DATABASE_PASSWORD`. H2 defaults to `jdbc:h2:file:./data/shopmate-ai`, user `sa` and a blank password. Hibernate schema updates are enabled. |
| Server | `SERVER_ADDRESS=127.0.0.1` and `SERVER_PORT=8080` by default. |

With a model enabled, the configured provider receives the request context, including eligible inventory and any supplied preferences. Photo search sends the image to the selected model. Voice input sends the recording to Sarvam.

### PostgreSQL, pgvector and Ollama with Docker Compose

The [Dockerfile](Dockerfile) copies a locally packaged JAR. Start Docker with Compose, set `SHOPMATE_DB_PASSWORD` to a unique password in the project's private `.env` file and run these commands from the project root.

```powershell
.\mvnw.cmd package
docker compose up --build
```

Open [the Compose app](http://127.0.0.1:8081). Keep the same database password across runs because the PostgreSQL volume persists. Use `docker compose down` to stop the services. Set `SHOPMATE_DOCKER_PORT` to change the host port.

[Compose](compose.yaml) starts PostgreSQL with pgvector and downloads Ollama’s `all-minilm` embedding model. It enables hybrid retrieval with `SHOPMATE_VECTOR_STORE=pgvector`, `SHOPMATE_PGVECTOR_ENABLED=true` and `AI_EMBEDDING_PROVIDER=ollama`. Chat still defaults to catalog mode. Ollama chat requires a separate chat model in the container.

## API

With the local server running, try a request in PowerShell.

```powershell
$body = @{ question = 'Best accessories under 2000' } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:8080/api/chat' -ContentType 'application/json' -Body $body
```

Only `question` is required. Optional fields include `language`, `category`, `budget`, `preferences`, up to four `productIds` and up to ten `history` entries. Each entry contains `role` (`user` or `assistant`), `text` and optional `productIds`. Preserve assistant IDs for follow-ups.

| Endpoint | Behavior |
| --- | --- |
| `GET /api/products?q=…` | Search by name or category. Omit `q` to list the catalog. |
| `GET /api/chat/capabilities` | Report whether chat AI and speech transcription are configured. |
| `POST /api/chat` | Return `answer`, `productIds`, `mode` (`catalog` or `ai`) and an optional `plan` with totals, alternatives and missing items. |
| `POST /api/chat/stream` | Send server-sent events with `activity` updates, one `token` containing the complete answer and a final `done` object. |
| `POST /api/products/visual` | Match a multipart `file` against up to three in-stock products using a vision-capable model. Accepts JPEG or PNG up to 4 MiB and 16 megapixels. |
| `POST /api/speech/transcribe` | Transcribe an audio upload in the multipart `file` field. |
| `GET /api/session` and `POST /api/session` | Check whether a password is required or exchange a JSON `password` for a bearer token. |

**Model Context Protocol (MCP).** Connect a Streamable HTTP client to `http://127.0.0.1:8080/mcp`. The server exposes [two read-only tools](src/main/java/com/example/agentspringai/tools/ProductTool.java), `search_products(query)` and `get_product_details(productId)`.

**API authentication.** [WorkspaceAccess](src/main/java/com/example/agentspringai/security/WorkspaceAccess.java) uses Spring Security for single-owner access. Set `SHOPMATE_PASSWORD_HASH` to a BCrypt hash to enable password verification. A successful sign-in returns a JWT for use in `Authorization: Bearer <token>`. Tokens expire after eight hours or on server restart. The bundled browser app uses local access without bearer tokens. Leave the hash unset for the browser demo.

**Browser and API responses.** The [React chat](src/main/frontend/src/main.jsx) displays the answer and product cards. API clients also receive activity events and a structured bundle plan with `total`, `remaining`, `alternativeTotal` and `missing` fields. Photo search and authenticated access are available through the API.

## Development and tests

Use Node.js 22 or newer for frontend development. With Spring Boot on port 8080, run these commands from the project root in another terminal.

```powershell
npm --prefix src/main/frontend ci
npm --prefix src/main/frontend test
npm --prefix src/main/frontend run dev
```

[Vite](http://localhost:5173) proxies `/api` to Spring Boot. Run `.\mvnw.cmd test` for the backend suite. To refresh the bundled UI and run the packaged app, stop the development servers and run the following from the project root.

```powershell
npm --prefix src/main/frontend run build
.\mvnw.cmd clean package
java -jar target/shopmate-ai-0.1.0-SNAPSHOT.jar
```

[Backend tests](src/test/java/com/example/agentspringai/chat/ShoppingTest.java) use in-memory H2 and cover budget boundaries, follow-up questions, bundle totals, invalid model selections and provider failure. [Frontend tests](src/main/frontend/src/chat.test.js) cover Unicode, interrupted streams and error handling.
