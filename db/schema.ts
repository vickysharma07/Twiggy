import { sql } from "drizzle-orm";
import { pgTable, text, integer, real, boolean, jsonb, timestamp, uuid, primaryKey } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").unique(), // nullable: mobile-only accounts have no email until one is verified
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull().default(""),
  address: text("address").notNull().default(""),
  city: text("city").notNull().default(""),
  lat: real("lat"),
  lng: real("lng"),
  diet: text("diet").notNull().default("nonveg"), // veg | nonveg | jain | eggetarian
  allergens: text("allergens").array().notNull().default(sql`'{}'::text[]`),
  budget: integer("budget").notNull().default(500),
  phone: text("phone").unique(), // E.164, set only after SMS verification
  emailVerifiedAt: timestamp("email_verified_at"),
  phoneVerifiedAt: timestamp("phone_verified_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const tokens = pgTable("tokens", {
  hash: text("hash").primaryKey(), // sha256 of bearer token
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at"), // null = non-expiring (test tokens); OTP sessions get 30 days
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const restaurants = pgTable("restaurants", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  cuisines: text("cuisines").array().notNull().default(sql`'{}'::text[]`),
  city: text("city").notNull().default(""),
  lat: real("lat").notNull().default(0),
  lng: real("lng").notNull().default(0),
  rating: real("rating").notNull().default(0),
  isOpen: boolean("is_open").notNull().default(true),
  description: text("description").notNull().default(""),
});

export const dishes = pgTable("dishes", {
  id: text("id").primaryKey(),
  restaurantId: text("restaurant_id").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  cuisine: text("cuisine").notNull().default(""),
  diet: text("diet").notNull().default("nonveg"), // veg | egg | nonveg
  jain: boolean("jain").notNull().default(false),
  spice: integer("spice").notNull().default(0),
  allergens: text("allergens").array().notNull().default(sql`'{}'::text[]`),
  price: integer("price").notNull(),
  prepMin: integer("prep_min").notNull().default(15),
  rating: real("rating").notNull().default(0),
});

export const carts = pgTable("carts", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  restaurantId: text("restaurant_id").notNull(),
  items: jsonb("items").$type<{ dishId: string; qty: number }[]>().notNull().default([]),
});

export const previews = pgTable("previews", {
  id: uuid("id").primaryKey().defaultRandom(), // the confirmation id
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  cartHash: text("cart_hash").notNull(),
  total: integer("total").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
});

export const orders = pgTable("orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  restaurantId: text("restaurant_id").notNull(),
  restaurantName: text("restaurant_name").notNull(),
  items: jsonb("items").$type<{ dishId: string; name: string; price: number; qty: number }[]>().notNull(),
  total: integer("total").notNull(),
  etaMin: integer("eta_min").notNull(),
  placedAt: timestamp("placed_at").notNull().defaultNow(),
  cancelledAt: timestamp("cancelled_at"),
  paymentId: text("payment_id"),
  paymentStatus: text("payment_status").notNull().default("NONE"), // NONE | PENDING | PAID | REFUNDED
  confirmationClaimedAt: timestamp("confirmation_claimed_at"),
  confirmationSentAt: timestamp("confirmation_sent_at"),
});

export const otpChallenges = pgTable("otp_challenges", {
  id: uuid("id").primaryKey().defaultRandom(),
  purpose: text("purpose").notNull(), // login | register | phone | add_email | add_phone | reset
  channel: text("channel").notNull(), // email | sms
  destination: text("destination").notNull(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  codeHash: text("code_hash"), // HMAC of the email OTP; SMS codes live at Twilio Verify
  payload: jsonb("payload").$type<Record<string, any>>(),
  attempts: integer("attempts").notNull().default(0),
  expiresAt: timestamp("expires_at").notNull(),
  lastSentAt: timestamp("last_sent_at").notNull().defaultNow(),
  consumedAt: timestamp("consumed_at"),
  ip: text("ip"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: timestamp("reset_at").notNull(),
});

export const favorites = pgTable("favorites", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // restaurant | dish
  refId: text("ref_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => ({ pk: primaryKey({ columns: [t.userId, t.kind, t.refId] }) }));
