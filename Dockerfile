FROM node:24

# Install dependencies (ffmpeg + yt-dlp)
RUN apt-get update && apt-get install -y ffmpeg python3 python3-pip
RUN pip3 install yt-dlp

# Set working directory
WORKDIR /app

# Copy package.json and install
COPY package*.json ./
RUN npm install

# Copy all project files
COPY . .

# Expose backend port
EXPOSE 4000

# Start server
CMD ["npm", "start"]
