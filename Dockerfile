# Builds the website, then serves it and the API from one small Python image.
FROM node:22-alpine AS website
WORKDIR /site
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /srv/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
# the server looks for the built website next to the backend folder
COPY --from=website /site/dist /srv/frontend/dist
RUN useradd --create-home ttd && mkdir -p data && chown ttd data
USER ttd
EXPOSE 8000
# one process only: live updates and sign-in limits are kept in memory
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
