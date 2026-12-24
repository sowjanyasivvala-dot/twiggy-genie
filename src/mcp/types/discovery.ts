import type { MenuDish, RestaurantSummary } from "@/types/commerce";
import type { DishWithRestaurantRecord } from "@/services/recommendation-engine";

export interface McpSanitizedRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  dishCount?: number;
}

export interface SearchRestaurantsMcpResult {
  restaurants: McpSanitizedRestaurant[];
  total: number;
}

export interface GetRestaurantDetailsMcpResult {
  restaurant: McpSanitizedRestaurant;
  menu?: MenuDish[];
  totalDishes: number;
}

export interface SearchDishesMcpResult {
  dishes: Array<{
    id: string;
    name: string;
    veg_type: MenuDish["veg_type"];
    jain_friendly: boolean;
    spice_level: number;
    allergens: string[];
    price: number;
    prep_minutes: number;
    rating: number;
    restaurant: Pick<
      DishWithRestaurantRecord["restaurant"],
      "id" | "name" | "city" | "cuisine" | "rating" | "open_hours" | "is_open" | "price_band"
    >;
  }>;
  total: number;
}

export interface RecommendedRestaurantEntry {
  rank: number;
  matchScore: number;
  reason: string;
  restaurant: Omit<McpSanitizedRestaurant, "description" | "lat" | "lng">;
  topDishes: Array<{
    id: string;
    name: string;
    veg_type: MenuDish["veg_type"];
    jain_friendly: boolean;
    spice_level: number;
    allergens: string[];
    price: number;
    prep_minutes: number;
    rating: number;
    matchScore: number;
    reason: string;
  }>;
}

export interface RecommendRestaurantsMcpResult {
  recommendations: RecommendedRestaurantEntry[];
  total: number;
  query: string;
}

export interface GetMenuMcpResult {
  restaurant: McpSanitizedRestaurant;
  dishes: MenuDish[];
  totalDishes: number;
}

export type DiscoveryMcpPrismaSource = RestaurantSummary;
