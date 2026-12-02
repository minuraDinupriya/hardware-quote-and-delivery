FROM node:22-bookworm-slim AS web
WORKDIR /build/web
COPY web/package*.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
ARG NEXT_PUBLIC_SHOP_PHONE
ARG NEXT_PUBLIC_SHOP_MAP_URL
ARG NEXT_PUBLIC_SHOP_ORIGIN
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM maven:3.9-eclipse-temurin-21 AS api
WORKDIR /build/api
COPY backend/pom.xml ./
COPY backend/src ./src
COPY --from=web /build/web/out /build/web/out
RUN mvn -B -DskipTests package

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=api /build/api/target/hardware-0.1.0.jar app.jar
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
