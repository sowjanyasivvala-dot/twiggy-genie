import { expect, test } from "@playwright/test";

test.describe("Twiggy Genie End-to-End Flow", () => {
  test("guests browse restaurants and city images cleanly while menu, cart, and orders enforce authentication", async ({
    page,
    request,
  }) => {
    const sessionId = `e2e_${Date.now()}`;
    await page.addInitScript((sid) => {
      window.localStorage.setItem("twiggy_genie_cart_session_v1", sid);
    }, sessionId);

    // 1. Homepage loading & verified images
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Your cravings\. Your rules\./i })
    ).toBeVisible();
    await expect(page.getByText("Explore by Cuisine")).toBeVisible();
    await expect(page.getByText("Popular Open Restaurants")).toBeVisible();
    await expect(page.getByText("Trending Dishes")).toBeVisible();

    // 2. Navigate to Restaurants discovery and verify guest browsing + city filters
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "Restaurants" })
      .click();
    await expect(page).toHaveURL(/\/restaurants/);
    await expect(
      page.getByRole("heading", { name: /Restaurants & Menus/i })
    ).toBeVisible();

    // Verify all 6 city options exist and city restaurant images load cleanly without broken elements
    const citySelect = page.getByLabel("Filter by city");
    for (const city of ["Hyderabad", "Bengaluru", "Mumbai", "Pune", "Chennai", "Delhi"]) {
      await citySelect.selectOption(city);
      await expect(page.locator("article").getByText(city).first()).toBeVisible();
      const firstImg = page.locator("article img").first();
      await firstImg.scrollIntoViewIfNeeded();
      await expect
        .poll(async () =>
          page.evaluate(() => {
            const imgs = Array.from(document.querySelectorAll<HTMLImageElement>("article img"));
            return imgs.map((img) => {
              img.scrollIntoView();
              return { src: img.getAttribute("src"), complete: img.complete, naturalWidth: img.naturalWidth };
            });
          })
        )
        .not.toContainEqual(expect.objectContaining({ naturalWidth: 0 }));
    }
    await citySelect.selectOption("");

    const searchBox = page.getByPlaceholder(
      /Search restaurants by name, cuisine, or city/i
    );
    await searchBox.fill("Chaat Hub 1");
    await expect(page.getByText("Chaat Hub 1")).toBeVisible();

    // Verify no broken <img> tags rendered on /restaurants
    await expect
      .poll(async () =>
        page.evaluate(() =>
          Array.from(document.querySelectorAll<HTMLImageElement>("img")).filter(
            (img) => !img.complete || img.naturalWidth === 0
          ).length
        )
      )
      .toBe(0);

    // 3. Guest clicking View Menu redirects cleanly to /login?next=/restaurants/R001
    await page.getByRole("link", { name: "View Menu" }).first().click();
    await expect(page).toHaveURL(/\/login\?next=%2Frestaurants%2FR001/);

    // Signup link from login preserves the return URL back to R001
    await expect(
      page.getByRole("link", { name: /Create an account/i })
    ).toHaveAttribute("href", "/signup?next=%2Frestaurants%2FR001");

    // 4. Backend auth checks reject unauthenticated menu, cart, and order access
    const unauthMenu = await request.get("/api/restaurants/R001/menu");
    expect(unauthMenu.status()).toBe(401);

    const unauthCart = await request.post("/api/cart", {
      data: { dishId: "D0001", quantity: 1 },
    });
    expect(unauthCart.status()).toBe(401);

    const unauthOrder = await request.post("/api/orders", {
      data: {},
    });
    expect(unauthOrder.status()).toBe(401);
  });

  test("responsive mobile layout supports homepage, login redirect from menu, cart drawer, floating Genie, and AI chat", async ({
    page,
  }) => {
    const sessionId = `e2e_mobile_${Date.now()}`;
    await page.addInitScript((sid) => {
      window.localStorage.setItem("twiggy_genie_cart_session_v1", sid);
    }, sessionId);

    // Desktop check
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await expect(page.getByText("Popular Open Restaurants")).toBeVisible();

    await page.goto("/assistant");
    await expect(page.getByRole("heading", { name: "AI Food Assistant" })).toBeVisible();

    await page.goto("/cart");
    await expect(page.getByRole("heading", { name: "Your Shopping Cart" })).toBeVisible();
    await expect(page.getByText("Sign in to view your cart")).toBeVisible();

    // Mobile viewport verification (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Your cravings\. Your rules\./i })
    ).toBeVisible();
    await expect(page.getByLabel("Toggle mobile menu")).toBeVisible();
    await expect(page.getByRole("button", { name: "Open AI Genie assistant" })).toBeVisible();

    await page.goto("/restaurants/R001");
    await expect(page).toHaveURL(/\/login\?next=%2Frestaurants%2FR001/);

    await page.getByRole("button", { name: "Open cart" }).click();
    await expect(page.getByRole("dialog", { name: "Shopping cart drawer" })).toBeVisible();
    await page.getByRole("button", { name: "Close cart drawer" }).click();

    await page.goto("/assistant");
    await expect(page.getByRole("heading", { name: "AI Food Assistant" })).toBeVisible();
    await expect(page.getByRole("button", { name: "History" })).toBeVisible();
  });

  test("AI assistant conversation history persists across browser refresh and supports delete", async ({
    page,
  }) => {
    const sessionId = `e2e_chat_${Date.now()}`;
    await page.addInitScript((sid) => {
      window.localStorage.setItem("twiggy_genie_cart_session_v1", sid);
    }, sessionId);

    // Create a persistent conversation in PostgreSQL and send a message via real /api/conversations
    // while intercepting /api/agent/chat only if GEMINI_API_KEY is missing so DB history persistence is verified end-to-end.
    await page.goto("/assistant");
    await expect(
      page.getByRole("heading", { name: "AI Food Assistant" })
    ).toBeVisible();

    // Create conversation via UI button (New Conversation) -> persisted in PostgreSQL
    const newConvBtn = page.getByRole("button", {
      name: "New Conversation",
      exact: true,
    });
    await expect(newConvBtn).toBeEnabled();
    await newConvBtn.click();
    const historyAside = page.getByLabel("Conversation history");
    await expect(
      historyAside.getByText("New Conversation").first()
    ).toBeVisible();

    // Browser refresh persistence: conversation remains loaded from PostgreSQL
    await page.reload();
    await expect(
      historyAside.getByText("New Conversation").first()
    ).toBeVisible();

    // Intercept /api/agent/chat only if GEMINI_API_KEY is not configured (503)
    await page.route("**/api/agent/chat", async (route) => {
      const response = await route.fetch();
      if (response.status() === 503) {
        const reqBody = route.request().postDataJSON() as {
          sessionId: string;
          conversationId?: string;
        };
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            sessionId: reqBody.sessionId,
            conversationId: reqBody.conversationId,
            assistantMessage:
              "I found Hyderabadi Veg Dum Biryani in Hyderabad for ₹185.",
            detectedIntent: "find_cuisine_or_dish",
            recommendations: [],
            requestedAction: "recommend_dishes",
            actionResult: { toolName: "recommend_dishes", status: "ok" },
            requiresConfirmation: false,
            error: null,
          }),
        });
        return;
      }
      await route.fulfill({ response });
    });

    const chatInput = page.getByLabel("Message Twiggy Genie");
    await chatInput.fill("Show me biryani restaurants in Hyderabad");
    await page.getByRole("button", { name: "Send" }).click();

    await expect(
      page.getByText(/Hyderabadi Veg Dum Biryani|biryani/i).first()
    ).toBeVisible();

    // Verify delete button removes the persisted conversation cleanly
    const deleteBtn = historyAside
      .locator("button[aria-label^='Delete conversation']")
      .first();
    await expect(deleteBtn).toBeVisible();
    await deleteBtn.click();
    await expect(
      historyAside.getByText("No saved conversations yet")
    ).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("HTTP MCP /api/mcp endpoint and /api/health serve live PostgreSQL data", async ({
    request,
  }) => {
    const healthRes = await request.get("/api/health");
    expect(healthRes.status()).toBe(200);
    const health = (await healthRes.json()) as {
      status: string;
      database: string;
      catalog: { restaurants: number; dishes: number };
    };
    expect(health.status).toBe("ok");
    expect(health.database).toBe("connected");
    expect(health.catalog).toEqual({ restaurants: 120, dishes: 3000 });

    const metaRes = await request.get("/api/mcp");
    expect(metaRes.status()).toBe(200);
    const meta = (await metaRes.json()) as {
      transport: string;
      tools: string[];
    };
    expect(meta.transport).toBe("streamable-http");
    expect(meta.tools).toEqual([
      "search_restaurants",
      "get_restaurant_details",
      "search_dishes",
      "recommend_restaurants",
      "get_menu",
    ]);

    const callRes = await request.post("/api/mcp", {
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      data: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "get_restaurant_details",
          arguments: { restaurantId: "R001", includeMenu: true },
        },
      },
    });
    expect(callRes.status()).toBe(200);
    const rpc = (await callRes.json()) as {
      result?: { isError?: boolean; content?: Array<{ text?: string }> };
    };
    expect(rpc.result?.isError).toBe(false);
    const parsed = JSON.parse(rpc.result?.content?.[0]?.text ?? "{}") as {
      restaurant?: { id?: string; name?: string };
      totalDishes?: number;
    };
    expect(parsed.restaurant?.id).toBe("R001");
    expect(parsed.totalDishes).toBe(25);
  });

  test("authentication pages and mobile navbar auth navigation render cleanly", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/login");
    await expect(
      page.getByRole("heading", { name: "Welcome back" })
    ).toBeVisible();
    await expect(page.getByLabel("Email Address")).toBeVisible();
    await expect(
      page.getByLabel("Password", { exact: true })
    ).toBeVisible();

    await page.goto("/signup");
    await expect(
      page.getByRole("heading", { name: "Create your Twiggy Genie account" })
    ).toBeVisible();
    await expect(page.getByLabel("Full Name")).toBeVisible();

    await page.goto("/forgot-password");
    await expect(
      page.getByRole("heading", { name: "Reset your password" })
    ).toBeVisible();

    await page.goto("/reset-password");
    await expect(
      page.getByRole("heading", { name: "Set a new password" })
    ).toBeVisible();

    await page.goto("/profile");
    await expect(
      page.getByRole("heading", { name: "Sign in to view your profile" })
    ).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/orders");
    await expect(
      page.getByRole("heading", { name: "My Orders" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Toggle mobile menu" }).click();
    const mobileNav = page.getByLabel("Mobile navigation");
    await expect(mobileNav.getByRole("link", { name: "Login" })).toBeVisible();
    await expect(
      mobileNav.getByRole("link", { name: "Sign Up" })
    ).toBeVisible();
  });
});
