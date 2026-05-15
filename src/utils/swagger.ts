const swaggerDefinition = {
    openapi: "3.0.0",
    info: {
        title: "E-Commerce Serverless API",
        version: "1.0.0",
        description:
            "E-commerce backend with OTP email auth, Prometheus metrics, and CloudWatch logging.",
        contact: { name: "Zhankrut", email: "zhankrutverma2802@gmail.com" },
    },
    servers: [
        { url: "http://localhost:4000", description: "Plain Express Dev" },
        { url: "https://9h7qeohhsh.execute-api.ap-south-1.amazonaws.com/dev", description: "Serverless Offline" },
    ],
    components: {
        securitySchemes: {
            BearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
        },
    },
    tags: [
        { name: "User", description: "Auth, OTP verification & user profile" },
        { name: "Category", description: "Product category management" },
        { name: "Product", description: "Product CRUD & filters" },
        { name: "Cart", description: "Shopping cart operations" },
        { name: "Order", description: "Order management" },
        { name: "Payment", description: "Payment processing" },
        { name: "Review", description: "Product reviews" },
        { name: "Inventory", description: "Stock management" },
        { name: "Admin", description: "Administrative endpoints" },
    ],
};

export const swaggerOptions = {
    swaggerDefinition,
    apis: ["./src/features/**/*.ts"],
};
