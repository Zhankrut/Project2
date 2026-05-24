/**
 * k6 Load Test — Project2 (direct microservice APIs, no Redis)
 *
 * Exercises the same user journeys as composer2/k6-test.js (dag.ts flows),
 * but calls each Lambda route through API Gateway instead of POST /composer.
 * Use identical SCENARIO / ONLY / VU settings when comparing to project1+composer.
 *
 * Usage
 * ─────
 * # Smoke (1 VU, 30 s)
 * k6 run -e SCENARIO=smoke -e BASE_URL=https://xxx.execute-api.region.amazonaws.com/dev k6-test.js
 *
 * # Average load
 * k6 run -e SCENARIO=load -e BASE_URL=https://xxx.../dev -e AUTH_TOKEN="Bearer eyJ..." k6-test.js
 *
 * # Stress / spike — same env vars as composer k6-test.js
 * k6 run -e SCENARIO=stress ...
 * k6 run -e SCENARIO=spike ...
 *
 * Run only a specific group
 * k6 run -e ONLY=dag_reads ...
 * Groups: dag_reads | dag_writes | dag_admin | legacy | errors
 *
 * Auth (required for dashboard, cart, admin, most writes)
 * k6 run -e AUTH_TOKEN="Bearer <jwt>" ...
 */

import http from "k6/http";
import { check, group, sleep } from "k6";
import { Rate, Trend, Counter } from "k6/metrics";
import { randomIntBetween } from "https://jslib.k6.io/k6-utils/1.4.0/index.js";

// ─── Configuration ────────────────────────────────────────────────────────────

const BASE_URL = (__ENV.BASE_URL || "https://zgao6cos20.execute-api.ap-south-1.amazonaws.com/dev").replace(/\/$/, "");
const AUTH = __ENV.AUTH_TOKEN || "";
const ONLY = __ENV.ONLY || "all";
/** Map internal /product/* paths to API Gateway /products/* (serverless.yml) */
const GATEWAY_PRODUCTS = (__ENV.GATEWAY_PRODUCTS || "true").toLowerCase() !== "false";

// ─── Custom metrics (aligned with composer k6-test.js for comparison) ─────────

const errorRate = new Rate("project2_error_rate");
const dagReadsDuration = new Trend("dag_reads_duration", true);
const dagWritesDuration = new Trend("dag_writes_duration", true);
const dagAdminDuration = new Trend("dag_admin_duration", true);
const legacyDuration = new Trend("legacy_duration", true);
const totalCostCounter = new Counter("total_invocation_cost_units");

// Estimated per-call cost units (from composer apiRegistry — same backend surface)
const COST = {
  read: 0.0002,
  write: 0.0002,
};

// ─── Scenario matrix (identical to composer k6-test.js) ───────────────────────

const SCENARIOS = {
  smoke: {
    executor: "constant-vus",
    vus: 1,
    duration: "30s",
  },
  load: {
    executor: "ramping-vus",
    startVUs: 0,
    stages: [
      { duration: "1m", target: 20 },
      { duration: "5m", target: 50 },
      { duration: "1m", target: 0 },
    ],
  },
  stress: {
    executor: "ramping-vus",
    startVUs: 0,
    stages: [
      { duration: "2m", target: 50 },
      { duration: "3m", target: 100 },
      { duration: "3m", target: 200 },
      { duration: "2m", target: 0 },
    ],
  },
  spike: {
    executor: "ramping-vus",
    startVUs: 0,
    stages: [
      { duration: "10s", target: 300 },
      { duration: "1m", target: 300 },
      { duration: "10s", target: 0 },
    ],
  },
};

const scenario = SCENARIOS[__ENV.SCENARIO] || SCENARIOS.smoke;

export const options = {
  scenarios: { project2: { ...scenario, exec: "project2Test" } },
  setupTimeout: "120s",
  thresholds: {
    http_req_duration: ["p(95)<3000"],
    project2_error_rate: ["rate<0.05"],
    dag_reads_duration: ["p(95)<3500"],
    dag_writes_duration: ["p(95)<2500"],
    dag_admin_duration: ["p(95)<3000"],
    legacy_duration: ["p(95)<3000"],
  },
};

// ─── Fixtures ───────────────────────────────────────────────────────────────────

const PRODUCT_IDS = [1, 2, 3, 4, 5, 10, 15, 20];
const CATEGORY_IDS = [1, 2, 3, 4, 5];
const ORDER_IDS = [1, 2, 3, 4, 5];
const CART_ITEM_IDS = [1, 2, 3];

function randomItem(arr) {
  return arr[randomIntBetween(0, arr.length - 1)];
}

// ─── HTTP helpers ─────────────────────────────────────────────────────────────

/** Internal service paths; rewrites /product → /products for API Gateway when enabled */
function apiPath(path) {
  if (GATEWAY_PRODUCTS && path.startsWith("/product") && !path.startsWith("/products")) {
    return path.replace(/^\/product/, "/products");
  }
  return path;
}

function url(path) {
  return `${BASE_URL}${apiPath(path)}`;
}

function headers(auth = true) {
  const h = { "Content-Type": "application/json" };
  if (auth && AUTH) h.Authorization = AUTH.startsWith("Bearer ") ? AUTH : `Bearer ${AUTH}`;
  return h;
}

function jsonHeaders(auth = true) {
  return headers(auth);
}

function request(method, path, body = null, auth = true, tags = {}) {
  const params = { headers: jsonHeaders(auth), tags };
  const target = url(path);
  switch (method) {
    case "GET":
      return http.get(target, params);
    case "POST":
      return body != null ? http.post(target, JSON.stringify(body), params) : http.post(target, null, params);
    case "PUT":
      return http.put(target, JSON.stringify(body), params);
    case "DELETE":
      return http.del(target, null, params);
    default:
      return http.request(method, target, body != null ? JSON.stringify(body) : null, params);
  }
}

function parseBody(res) {
  try {
    return JSON.parse(res.body);
  } catch {
    return null;
  }
}

function checkApi(res, tag, { allow401 = false } = {}) {
  const body = parseBody(res);
  const ok = check(res, {
    [`${tag}: status ok`]: (r) => (allow401 && r.status === 401) || r.status === 200,
    [`${tag}: success`]: () => (allow401 && res.status === 401) || body?.success === true,
  });
  errorRate.add(!ok);
  return { ok, body };
}

/** Wall-clock for a flow; records cost units by step count */
function recordFlow(metric, startMs, steps, costPerStep = COST.read) {
  const duration = Date.now() - startMs;
  metric.add(duration);
  totalCostCounter.add(steps * costPerStep);
  return duration;
}

/** Parallel GET batch (dag read flows) */
function parallelGets(calls, tag, metric = dagReadsDuration) {
  const start = Date.now();
  const reqs = calls.map((c) => {
    const params = {
      headers: jsonHeaders(c.auth !== false),
      tags: { name: c.name || tag },
    };
    return ["GET", url(c.path), null, params];
  });
  const responses = http.batch(reqs);
  let allOk = true;
  responses.forEach((res, i) => {
    const allow401 = calls[i].allow401 === true;
    const { ok } = checkApi(res, `${tag}:${calls[i].name}`, { allow401 });
    if (!ok) allOk = false;
  });
  errorRate.add(!allOk);
  recordFlow(metric, start, calls.length);
  return { responses, allOk };
}

// ─── Flow implementations (mirror dag.ts + composer k6-test.js) ───────────────

function flowProductPage() {
  const productId = randomItem(PRODUCT_IDS);
  const categoryId = randomItem(CATEGORY_IDS);
  parallelGets(
    [
      { path: `/product/${productId}`, name: "getProduct", auth: false },
      { path: `/reviews/product/${productId}`, name: "getReviews", auth: false },
      { path: `/inventory/${productId}`, name: "getInventory", auth: false, allow401: true },
      { path: `/categories/${categoryId}`, name: "getCategory", auth: false },
    ],
    "productPage"
  );
}

function flowDashboardLoad() {
  parallelGets(
    [
      { path: "/user/profile", name: "profile" },
      { path: "/cart", name: "cart" },
      { path: "/orders", name: "orders" },
      { path: "/categories", name: "categories" },
      { path: "/product", name: "products" },
    ],
    "dashboardLoad"
  );
}

function flowBrowsePage() {
  parallelGets(
    [
      { path: `/product/search?query=${encodeURIComponent("shirt")}`, name: "searchResults", auth: false },
      { path: "/categories", name: "categories", auth: false },
    ],
    "browsePage"
  );
}

function flowOrderDetail() {
  const orderId = randomItem(ORDER_IDS);
  parallelGets(
    [
      { path: `/orders/${orderId}`, name: "order" },
      { path: `/payment/order/${orderId}`, name: "payment" },
    ],
    "orderDetail"
  );
}

function flowAddToCart() {
  const start = Date.now();
  const addRes = request("POST", "/cart/add", {
    product_id: randomItem(PRODUCT_IDS),
    quantity: randomIntBetween(1, 3),
  });
  const { ok: addOk } = checkApi(addRes, "addToCart:add");
  const getRes = request("GET", "/cart");
  const { ok: getOk } = checkApi(getRes, "addToCart:get");
  errorRate.add(!(addOk && getOk));
  recordFlow(dagWritesDuration, start, 2, COST.write);
}

function flowUpdateCart() {
  const start = Date.now();
  const updateRes = request("PUT", `/cart/update/${randomItem(CART_ITEM_IDS)}`, {
    quantity: randomIntBetween(1, 5),
  });
  const { ok: uOk } = checkApi(updateRes, "updateCart:update");
  const getRes = request("GET", "/cart");
  const { ok: gOk } = checkApi(getRes, "updateCart:get");
  errorRate.add(!(uOk && gOk));
  recordFlow(dagWritesDuration, start, 2, COST.write);
}

function flowRemoveFromCart() {
  const start = Date.now();
  const removeRes = request("DELETE", `/cart/remove/${randomItem(CART_ITEM_IDS)}`);
  const { ok: rOk } = checkApi(removeRes, "removeFromCart:remove");
  const getRes = request("GET", "/cart");
  const { ok: gOk } = checkApi(getRes, "removeFromCart:get");
  errorRate.add(!(rOk && gOk));
  recordFlow(dagWritesDuration, start, 2, COST.write);
}

function flowCancelOrder() {
  const start = Date.now();
  const orderId = randomItem(ORDER_IDS);
  const productId = randomItem(PRODUCT_IDS);
  const cancelRes = request("PUT", `/orders/${orderId}/cancel`);
  const { ok: cOk } = checkApi(cancelRes, "cancelOrder:cancel");
  const invRes = request("GET", `/inventory/${productId}`);
  const { ok: iOk } = checkApi(invRes, "cancelOrder:inventory");
  errorRate.add(!(cOk && iOk));
  recordFlow(dagWritesDuration, start, 2, COST.write);
}

function flowCreateProduct() {
  const start = Date.now();
  const formRes = http.post(
    url("/product"),
    {
      name: `LoadTest Product ${Date.now()}`,
      description: "Load-test product",
      price: String(randomIntBetween(100, 5000)),
      stock_quantity: String(randomIntBetween(10, 200)),
      categoryId: String(randomItem(CATEGORY_IDS)),
    },
    { headers: headers(true), tags: { name: "createProduct:create" } }
  );
  const { ok: createOk, body: createBody } = checkApi(formRes, "createProduct:create");
  const productId = createBody?.data?.productId;
  let invOk = false;
  if (productId) {
    const invRes = request(
      "PUT",
      `/inventory/update/${productId}`,
      { stock_quantity: randomIntBetween(10, 200) }
    );
    ({ ok: invOk } = checkApi(invRes, "createProduct:inventory"));
  } else {
    errorRate.add(true);
  }
  errorRate.add(!(createOk && invOk));
  recordFlow(dagWritesDuration, start, 2, COST.write);
}

function flowCodPayment() {
  const start = Date.now();
  const orderId = randomItem(ORDER_IDS);
  const initRes = request("POST", "/payment/initiate", {
    order_id: orderId,
    payment_method: "cod",
  });
  const { ok: initOk, body: initBody } = checkApi(initRes, "codPayment:initiate");
  const paymentId = initBody?.data?.paymentId;
  let confirmOk = false;
  if (paymentId) {
    const confirmRes = request("POST", "/payment/confirm", { payment_id: paymentId });
    ({ ok: confirmOk } = checkApi(confirmRes, "codPayment:confirm"));
  } else {
    errorRate.add(true);
  }
  errorRate.add(!(initOk && confirmOk));
  recordFlow(dagWritesDuration, start, 2, COST.write);
}

function flowAdminDashboard() {
  parallelGets(
    [
      { path: "/admin/users", name: "users" },
      { path: "/admin/orders", name: "orders" },
      { path: "/admin/payments", name: "payments" },
      { path: "/admin/reports/sales", name: "salesReport" },
    ],
    "adminDashboard",
    dagAdminDuration
  );
}

function flowLegacySequential() {
  const start = Date.now();
  const profileRes = request("GET", "/user/profile");
  const { ok: pOk } = checkApi(profileRes, "legacy:profile");
  const cartRes = request("GET", "/cart");
  const { ok: cOk } = checkApi(cartRes, "legacy:cart");
  const ok = pOk && cOk;
  errorRate.add(!ok);
  recordFlow(legacyDuration, start, 2);
}

// ─── Main test function ─────────────────────────────────────────────────────────

export function project2Test() {
  if (ONLY === "all" || ONLY === "dag_reads") {
    group("dag_reads", () => {
      group("productPage", flowProductPage);
      sleep(0.1);
      group("dashboardLoad", flowDashboardLoad);
      sleep(0.1);
      group("browsePage", flowBrowsePage);
      sleep(0.1);
      group("orderDetail", flowOrderDetail);
    });
  }

  sleep(randomIntBetween(1, 2));

  if (ONLY === "all" || ONLY === "dag_writes") {
    group("dag_writes", () => {
      group("addToCart", flowAddToCart);
      sleep(0.2);
      group("updateCart", flowUpdateCart);
      sleep(0.2);
      group("removeFromCart", flowRemoveFromCart);
      sleep(0.2);
      group("cancelOrder", flowCancelOrder);
      sleep(0.2);
      group("createProduct", flowCreateProduct);
      sleep(0.2);
      group("codPayment", flowCodPayment);
    });
  }

  sleep(randomIntBetween(1, 2));

  if (ONLY === "all" || ONLY === "dag_admin") {
    group("dag_admin", () => {
      group("adminDashboard", flowAdminDashboard);
    });
  }

  sleep(randomIntBetween(1, 2));

  if (ONLY === "all" || ONLY === "legacy") {
    group("legacy", () => {
      group("legacy_two_reads", flowLegacySequential);
    });
  }

  sleep(randomIntBetween(1, 2));

  if ((ONLY === "all" || ONLY === "errors") && randomIntBetween(1, 4) === 1) {
    group("errors", () => {
      group("unknown_route", () => {
        const res = request("GET", "/this-route-does-not-exist");
        check(res, { "unknown_route: 404": (r) => r.status === 404 });
      });
      sleep(0.1);

      group("malformed_json", () => {
        const res = http.post(url("/cart/add"), "not json", {
          headers: { "Content-Type": "application/json", Authorization: headers(true).Authorization },
        });
        check(res, { "malformed_json: non-200": (r) => r.status !== 200 });
      });
      sleep(0.1);

      group("no_auth_on_dashboard", () => {
        const res = request("GET", "/user/profile", null, false);
        check(res, {
          "no_auth: status 401": (r) => r.status === 401,
        });
      });
      sleep(0.1);

      group("no_auth_on_cart", () => {
        const res = request("GET", "/cart", null, false);
        check(res, {
          "no_auth_cart: status 401": (r) => r.status === 401,
        });
      });
    });
  }

  sleep(randomIntBetween(1, 3));
}

// ─── Lifecycle ──────────────────────────────────────────────────────────────────

export function setup() {
  const healthUrl = url("/user/health");
  const attempts = Number(__ENV.HEALTH_RETRIES || 3);
  const pauseSec = Number(__ENV.HEALTH_RETRY_PAUSE || 5);
  let res;

  for (let i = 1; i <= attempts; i++) {
    res = http.get(healthUrl, { timeout: "60s", tags: { name: "health_check" } });
    if (res.status === 200) break;
    if (i < attempts) sleep(pauseSec);
  }

  if (res.status !== 200) {
    const hint =
      res.status === 0
        ? `No TCP/HTTP response. Try: curl ${healthUrl}`
        : `HTTP ${res.status}: ${res.body}`;
    throw new Error(`Health check failed after ${attempts} attempt(s). ${hint}`);
  }

  if (!AUTH && (ONLY === "all" || ONLY !== "dag_reads")) {
    console.warn("WARN: AUTH_TOKEN not set — authenticated flows will fail.");
  }

  console.log(`✓ Health check passed. Target: ${BASE_URL}`);
  console.log(`  Scenario         : ${__ENV.SCENARIO || "smoke"}`);
  console.log(`  Gateway /products: ${GATEWAY_PRODUCTS}`);
  console.log(`  Only             : ${ONLY}`);
  console.log(`  Compare with     : composer2/k6-test.js (project1 + Redis via /composer)`);
}

export function teardown() {
  console.log("Load test complete.");
}
