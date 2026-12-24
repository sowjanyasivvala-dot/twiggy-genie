import { Type, type FunctionDeclaration } from "@google/genai";

export const AGENT_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "search_restaurants",
    description:
      "Search and list restaurants by city, cuisine, open status, price band, or name.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        city: {
          type: Type.STRING,
          description:
            "Canonical city name: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, or Pune.",
        },
        cuisine: {
          type: Type.STRING,
          description: "Cuisine category such as South Indian, North Indian, Biryani, Chinese, Street Food, Healthy, Desserts, or Seafood.",
        },
        search: {
          type: Type.STRING,
          description: "Free-text search across restaurant name, cuisine, or city.",
        },
        isOpen: {
          type: Type.BOOLEAN,
          description: "Set true to include only currently open restaurants.",
        },
        priceBand: {
          type: Type.INTEGER,
          description: "Price band from 1 (budget) to 4 (premium).",
        },
        limit: {
          type: Type.INTEGER,
          description: "Maximum number of restaurants to return (1 to 20).",
        },
      },
    },
  },
  {
    name: "get_restaurant_menu",
    description:
      "Retrieve a specific restaurant's menu and details using its restaurant ID (e.g., R001).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        restaurantId: {
          type: Type.STRING,
          description: "Restaurant ID such as R001.",
        },
        vegType: {
          type: Type.STRING,
          description: "Dietary filter: veg, egg, or nonveg.",
        },
        jainFriendly: {
          type: Type.BOOLEAN,
          description: "Set true for Jain-friendly dishes only.",
        },
        maxPrice: {
          type: Type.INTEGER,
          description: "Maximum dish price in INR.",
        },
        excludeAllergens: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "List of allergens to exclude (e.g. peanut, dairy, gluten).",
        },
        search: {
          type: Type.STRING,
          description: "Filter dishes by name.",
        },
      },
      required: ["restaurantId"],
    },
  },
  {
    name: "recommend_dishes",
    description:
      "Find and rank open-restaurant dishes matching natural-language cravings, dietary rules, allergens, spice level, meal type, city, and budget.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: "Natural-language food request including any constraints.",
        },
        limit: {
          type: Type.INTEGER,
          description: "Maximum number of recommendations to return (1 to 12).",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "get_cart",
    description:
      "Retrieve the current user's shopping cart items, quantities, and backend-calculated subtotal and total.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "add_to_cart",
    description:
      "Add a dish to the current user's cart. Identify the dish by dishId (e.g. D0001), 1-based itemIndex from recent recommendations/menu, or dishName.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        dishId: {
          type: Type.STRING,
          description: "Exact dish ID such as D0001.",
        },
        itemIndex: {
          type: Type.INTEGER,
          description: "1-based position from the latest recommended dishes or menu.",
        },
        dishName: {
          type: Type.STRING,
          description: "Dish name if dishId or itemIndex is not provided.",
        },
        quantity: {
          type: Type.INTEGER,
          description: "Whole number quantity to add (1 to 50). Defaults to 1.",
        },
      },
    },
  },
  {
    name: "update_cart_quantity",
    description:
      "Update the quantity of a dish in the current user's cart. Setting quantity to 0 removes the dish.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        dishId: {
          type: Type.STRING,
          description: "Exact dish ID such as D0001.",
        },
        itemIndex: {
          type: Type.INTEGER,
          description: "1-based position from the cart or latest recommendations.",
        },
        dishName: {
          type: Type.STRING,
          description: "Dish name in the cart.",
        },
        quantity: {
          type: Type.INTEGER,
          description: "New quantity (0 to 50).",
        },
      },
      required: ["quantity"],
    },
  },
  {
    name: "remove_from_cart",
    description:
      "Remove a specific dish from the current user's cart or clear the entire cart when removeAll is true.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        dishId: {
          type: Type.STRING,
          description: "Exact dish ID to remove.",
        },
        itemIndex: {
          type: Type.INTEGER,
          description: "1-based position of the item in the cart.",
        },
        dishName: {
          type: Type.STRING,
          description: "Dish name to remove from the cart.",
        },
        removeAll: {
          type: Type.BOOLEAN,
          description: "Set true only to clear the entire cart.",
        },
      },
    },
  },
  {
    name: "place_order",
    description:
      "Preview or place an order from the current user's cart. Requires explicit user confirmation (confirmed=true) only after showing an order summary.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        confirmed: {
          type: Type.BOOLEAN,
          description:
            "Must be false when first preparing checkout, and true only after explicit user confirmation.",
        },
        customerName: {
          type: Type.STRING,
          description: "Optional customer name for delivery.",
        },
        deliveryAddress: {
          type: Type.STRING,
          description: "Optional delivery address.",
        },
        notes: {
          type: Type.STRING,
          description: "Optional kitchen or delivery notes.",
        },
      },
    },
  },
  {
    name: "get_order_status",
    description:
      "Check the status and details of an order belonging to the current session.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        orderId: {
          type: Type.STRING,
          description: "Order ID such as ORD-20261224-A1B2C3. Omit to check the latest order in this session.",
        },
      },
    },
  },
];
