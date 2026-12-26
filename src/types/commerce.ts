import type { VegType } from "@/generated/prisma/enums";

export type OrderStatus =
  | "confirmed"
  | "preparing"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export interface RestaurantRecord {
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
}

export interface RestaurantSummary extends RestaurantRecord {
  dishCount: number;
}

export interface RestaurantsListResponse {
  restaurants: RestaurantSummary[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  filters: {
    cities: string[];
    cuisines: string[];
  };
}

export interface MenuDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export interface RestaurantMenuResponse {
  restaurant: RestaurantRecord;
  dishes: MenuDish[];
  totalDishes: number;
}

export interface CartItemView {
  id: string;
  dishId: string;
  quantity: number;
  dish: MenuDish;
  restaurant: {
    id: string;
    name: string;
    city: string;
    is_open: boolean;
    open_hours: string;
  };
  unitPrice: number;
  lineTotal: number;
}

export interface CartSummary {
  id: string | null;
  sessionId: string;
  items: CartItemView[];
  itemCount: number;
  uniqueItemCount: number;
  subtotal: number;
  deliveryFee: number;
  total: number;
  currency: "INR";
  hasUnavailableItems: boolean;
}

export interface CartResponse {
  cart: CartSummary;
}

export interface OrderItemView {
  id: string;
  dishId: string;
  restaurantId: string;
  dishName: string;
  restaurantName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  prepMinutes: number;
}

export interface OrderStatusHistoryEntry {
  id: string;
  status: OrderStatus;
  note: string | null;
  changedAt: string;
}

export interface OrderView {
  id: string;
  sessionId: string;
  userId?: string | null;
  idempotencyKey: string | null;
  status: OrderStatus;
  customerName: string | null;
  deliveryAddress: string | null;
  notes: string | null;
  subtotal: number;
  deliveryFee: number;
  total: number;
  currency: "INR";
  estimatedEtaMinutes: number;
  createdAt: string;
  updatedAt: string;
  items: OrderItemView[];
  statusHistory?: OrderStatusHistoryEntry[];
}

export interface OrderResponse {
  order: OrderView;
}

export interface OrdersListResponse {
  orders: OrderView[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface DishSearchItem extends MenuDish {
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    rating: number;
    open_hours: string;
    is_open: boolean;
    price_band: number;
  };
}

export interface DishSearchResponse {
  dishes: DishSearchItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
