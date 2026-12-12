FROM node:22-alpine
WORKDIR /app
COPY . .
RUN npm ci
# Mount a permanent disk at /data so saved replays survive restarts.
# To serve the frontend from the same address, copy its dist folder in and set WEB_ROOT.
ENV PORT=8080 DB_PATH=/data/replays.db
EXPOSE 8080
CMD ["npm", "start"]
