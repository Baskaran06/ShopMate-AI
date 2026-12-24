# ShopMate AI

ShopMate is a React and Spring Boot shopping assistant. It uses the same product database for browsing, price filters, saved product cards, comparisons, Spring AI chat, and MCP lookups.

[Desktop preview](docs/desktop.png) · [Mobile preview](docs/mobile.png)

## Run on Windows

Install a JDK version 21 or newer and start the app from the project root. The Maven wrapper handles Maven, and a production UI is already included.

```powershell
.\mvnw.cmd spring-boot:run
```

Open [ShopMate](http://localhost:8080). To run the packaged version instead, use the following commands.

```powershell
.\mvnw.cmd package
java -jar target/shopmate-ai-0.1.0-SNAPSHOT.jar
```

## Local configuration

The app reads an optional, ignored `.env` file in the working directory. Use one KEY=value per line, without quotes. Environment variables take precedence. Never share the file or include it with a distribution. Restart after configuration changes.

| Variable | Use |
| --- | --- |
| AI_PROVIDER | `none` by default. Choose `google-genai`, `openai` or `ollama` for generative replies. |
| GOOGLE_API_KEY, GOOGLE_CHAT_MODEL | Gemini key and model. Defaults to `gemini-flash-lite-latest`. |
| OPENAI_API_KEY, OPENAI_CHAT_MODEL | OpenAI key and model. Defaults to `gpt-4o-mini`. |
| OLLAMA_BASE_URL, OLLAMA_CHAT_MODEL | Local Ollama server and installed model. Defaults to localhost port 11434 and `llama3.2`. |
| DATABASE_URL, DATABASE_USERNAME, DATABASE_PASSWORD | JDBC settings for PostgreSQL or H2. Default database is `jdbc:h2:file:./data/shopmate-ai` with user `sa` and a blank password. |
| SARVAM_API_KEY | Enables short voice recordings. Microphone permission and HTTPS or localhost are required. |
| SERVER_PORT | Defaults to 8080. |

The app inserts ten sample products only when the products table is empty. Backup databases before pointing the app at a new installation. Hibernate schema updates are enabled.

## Shopping flow

- Start a chat with Ctrl+K. Press Enter to send and Shift+Enter for a new line. Set a budget and category to restrict results. Reset the selectors to remove those filters.
- Select the heart on a product to save it. Open a product to check its description and stock. Compare two or three items, then use **Ask ShopMate** for a recommendation.
- Reply language supports English, Hindi and Tamil. Dictation stops after 27 seconds and puts the transcript in the input for review.
- Chat sends the last ten messages and eligible inventory to the selected provider. Product links are resolved against the catalog. The model can still make mistakes, so check the product cards for current prices and stock.
- With no model, an empty response, a provider failure, or a 15-second pause between chunks, the server falls back to catalog search. This mode uses English keywords, product names, price limits and prior selections. It has limited language understanding.
- Saved items, comparisons, the local profile and up to 30 chats with 100 messages each live in browser storage. Clearing site data removes them. Inventory remains in the database.
- Product images are generated illustrations for the sample catalog. See [asset notes](ARTWORK.md). This app supports product discovery and does not place orders or process payments.

## Development and tests

Use Node.js 22 or newer. Run Spring Boot on port 8080, then run Vite in a separate terminal.

```powershell
Set-Location src/main/frontend
npm ci
npm test
npm run dev
```

Vite serves [the development app](http://localhost:5173) and proxies API calls. After UI changes, rebuild the static resources before packaging. From the project root run

```powershell
npm --prefix src/main/frontend run build
.\mvnw.cmd clean package
```

The backend tests use isolated in-memory H2 and exercise the fallback without any provider credentials. Run them separately with `.\mvnw.cmd test`.

## API

- `GET /api/products?q=...` searches names and categories. Omit q for all products.
- `GET /api/chat/capabilities` reports model and voice configuration.
- `POST /api/chat` accepts JSON and returns answer, productIds and mode. The same input works at `/api/chat/stream`, where SSE token events are provisional and the done event contains the final JSON.
- `POST /api/speech/transcribe` accepts a multipart audio file named file.
- The MCP server exposes `search_products` and `get_product_details` over Streamable HTTP.

Example request

```json
{
  "question": "Which accessories fit my budget?",
  "language": "English",
  "category": "Accessories",
  "budget": 3000,
  "history": [],
  "productIds": []
}
```

Only question is required. For follow-ups, history entries contain role, text and optional productIds. Supply productIds at the top level to limit a comparison to selected items.

Use locally or behind access controls. There is no account authentication or provider quota enforcement in this project.

