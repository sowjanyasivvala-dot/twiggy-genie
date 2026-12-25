import type { Prisma } from "@/generated/prisma/client";
import type { MenuQuery, RestaurantsQuery } from "@/schemas/commerce";
import { CommerceServiceError } from "@/services/commerce-helpers";
import type {
  MenuDish,
  RestaurantMenuResponse,
  RestaurantRecord,
  RestaurantsListResponse,
} from "@/types/commerce";

export interface RestaurantListItemRecord extends RestaurantRecord {
  _count?: {
    dishes: number;
  };
}

export interface RestaurantPrismaClient {
  restaurant: {
    findMany: (args: {
      where?: Prisma.RestaurantWhereInput;
      skip?: number;
      take?: number;
      orderBy?: Prisma.RestaurantOrderByWithRelationInput[];
      select?: Prisma.RestaurantSelect;
    }) => Promise<Array<Partial<RestaurantListItemRecord> & { city?: string; cuisine?: string }>>;
    count: (args: { where?: Prisma.RestaurantWhereInput }) => Promise<number>;
    findUnique: (args: {
      where: Prisma.RestaurantWhereUniqueInput;
      select: Prisma.RestaurantSelect;
    }) => Promise<RestaurantRecord | null>;
  };
  dish: {
    findMany: (args: {
      where?: Prisma.DishWhereInput;
      orderBy?: Prisma.DishOrderByWithRelationInput[];
      select: Prisma.DishSelect;
    }) => Promise<MenuDish[]>;
  };
}

const META_CACHE_TTL_MS = 60_000;
const restaurantMetaCache = new WeakMap<
  RestaurantPrismaClient,
  { expiresAt: number; cities: string[]; cuisines: string[] }
>();

async function getRestaurantFilterMetadata(
  prisma: RestaurantPrismaClient
): Promise<{ cities: string[]; cuisines: string[] }> {
  const now = Date.now();
  const cached = restaurantMetaCache.get(prisma);
  if (cached && cached.expiresAt > now) {
    return { cities: cached.cities, cuisines: cached.cuisines };
  }

  const metaRows = await prisma.restaurant.findMany({
    select: {
      city: true,
      cuisine: true,
    },
  });

  const cities = Array.from(
    new Set(
      metaRows
        .map((row) => row.city)
        .filter((value): value is string => typeof value === "string")
    )
  ).sort((a, b) => a.localeCompare(b));

  const cuisines = Array.from(
    new Set(
      metaRows
        .map((row) => row.cuisine)
        .filter((value): value is string => typeof value === "string")
    )
  ).sort((a, b) => a.localeCompare(b));

  restaurantMetaCache.set(prisma, {
    expiresAt: now + META_CACHE_TTL_MS,
    cities,
    cuisines,
  });

  return { cities, cuisines };
}

function buildRestaurantOrderBy(
  sortBy?: RestaurantsQuery["sortBy"]
): Prisma.RestaurantOrderByWithRelationInput[] {
  if (sortBy === "price_band") {
    return [{ is_open: "desc" }, { price_band: "asc" }, { rating: "desc" }];
  }
  if (sortBy === "name") {
    return [{ is_open: "desc" }, { name: "asc" }, { id: "asc" }];
  }
  return [{ is_open: "desc" }, { rating: "desc" }, { id: "asc" }];
}

/**
 * Lists restaurants with optional city, cuisine, open-status, price-band,
 * search filtering, sorting, and pagination.
 */
export async function listRestaurants(
  prisma: RestaurantPrismaClient,
  query: RestaurantsQuery
): Promise<RestaurantsListResponse> {
  const andConditions: Prisma.RestaurantWhereInput[] = [];

  if (query.city) {
    andConditions.push({
      city: { equals: query.city, mode: "insensitive" },
    });
  }

  if (query.cuisine) {
    andConditions.push({
      cuisine: { equals: query.cuisine, mode: "insensitive" },
    });
  }

  if (query.isOpen !== undefined) {
    andConditions.push({ is_open: query.isOpen === "true" });
  }

  if (query.priceBand !== undefined) {
    andConditions.push({ price_band: query.priceBand });
  }

  if (query.maxPriceBand !== undefined) {
    andConditions.push({ price_band: { lte: query.maxPriceBand } });
  }

  if (query.minRating !== undefined) {
    andConditions.push({ rating: { gte: query.minRating } });
  }

  if (query.location) {
    andConditions.push({
      OR: [
        { city: { contains: query.location, mode: "insensitive" } },
        { description: { contains: query.location, mode: "insensitive" } },
        { name: { contains: query.location, mode: "insensitive" } },
      ],
    });
  }

  if (query.search) {
    andConditions.push({
      OR: [
        { name: { contains: query.search, mode: "insensitive" } },
        { cuisine: { contains: query.search, mode: "insensitive" } },
        { city: { contains: query.search, mode: "insensitive" } },
      ],
    });
  }

  const where: Prisma.RestaurantWhereInput =
    andConditions.length > 0 ? { AND: andConditions } : {};

  const skip = (query.page - 1) * query.limit;

  const [records, total, metadata] = await Promise.all([
    prisma.restaurant.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: buildRestaurantOrderBy(query.sortBy),
      select: {
        id: true,
        name: true,
        city: true,
        cuisine: true,
        description: true,
        lat: true,
        lng: true,
        rating: true,
        open_hours: true,
        is_open: true,
        price_band: true,
        _count: {
          select: { dishes: true },
        },
      },
    }),
    prisma.restaurant.count({ where }),
    getRestaurantFilterMetadata(prisma),
  ]);

  const { cities, cuisines } = metadata;

  const restaurants = (records as RestaurantListItemRecord[]).map((row) => ({
    id: row.id,
    name: row.name,
    city: row.city,
    cuisine: row.cuisine,
    description: row.description,
    lat: row.lat,
    lng: row.lng,
    rating: row.rating,
    open_hours: row.open_hours,
    is_open: row.is_open,
    price_band: row.price_band,
    dishCount: row._count?.dishes ?? 0,
  }));

  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

  return {
    restaurants,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages,
    },
    filters: {
      cities,
      cuisines,
    },
  };
}

/**
 * Retrieves a restaurant's profile and filtered menu dishes ordered by rating.
 */
export async function getRestaurantMenu(
  prisma: RestaurantPrismaClient,
  restaurantId: string,
  query: MenuQuery
): Promise<RestaurantMenuResponse> {
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    select: {
      id: true,
      name: true,
      city: true,
      cuisine: true,
      description: true,
      lat: true,
      lng: true,
      rating: true,
      open_hours: true,
      is_open: true,
      price_band: true,
    },
  });

  if (!restaurant) {
    throw new CommerceServiceError(
      404,
      "RESTAURANT_NOT_FOUND",
      `Restaurant "${restaurantId}" was not found.`
    );
  }

  const andConditions: Prisma.DishWhereInput[] = [
    { restaurant_id: restaurantId },
  ];

  if (query.vegType) {
    andConditions.push({ veg_type: query.vegType });
  }

  if (query.jainFriendly !== undefined) {
    andConditions.push({ jain_friendly: query.jainFriendly === "true" });
  }

  if (query.maxPrice !== undefined) {
    andConditions.push({ price: { lte: query.maxPrice } });
  }

  if (query.excludeAllergens) {
    const excluded = query.excludeAllergens
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);

    if (excluded.length > 0) {
      andConditions.push({
        NOT: {
          allergens: {
            hasSome: excluded,
          },
        },
      });
    }
  }

  if (query.search) {
    andConditions.push({
      name: {
        contains: query.search,
        mode: "insensitive",
      },
    });
  }

  const dishes = await prisma.dish.findMany({
    where: { AND: andConditions },
    orderBy: [{ rating: "desc" }, { price: "asc" }, { id: "asc" }],
    select: {
      id: true,
      restaurant_id: true,
      name: true,
      veg_type: true,
      jain_friendly: true,
      spice_level: true,
      allergens: true,
      price: true,
      prep_minutes: true,
      rating: true,
    },
  });

  return {
    restaurant,
    dishes,
    totalDishes: dishes.length,
  };
}
