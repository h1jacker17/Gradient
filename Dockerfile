FROM node:24-bookworm-slim AS build
WORKDIR /build
COPY handoff/package*.json ./
RUN npm ci --no-fund --no-audit --ignore-scripts
COPY handoff/ ./
RUN npm run build

FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8080
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app/ ./app/
COPY --from=build /build/dist ./handoff/dist
USER 10001
EXPOSE 8080
CMD ["sh", "-c", "exec python -m uvicorn app.main:app --host 0.0.0.0 --port \"$PORT\" --no-access-log --workers 1"]
