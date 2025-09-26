FROM node:24

# Install ffmpeg
# RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg \
    # && rm -rf /var/lib/apt/lists/*
# Install yt-dlp
    # RUN apt-get update && apt-get install -y ffmpeg python3-pip
    # RUN pip3 install -U yt-dlp
    
# Install yt-dlp
RUN apt-get update && apt-get install -y ffmpeg curl \
    && curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp \
    && chmod a+rx /usr/local/bin/yt-dlp


# Set working directory
WORKDIR /app

# Copy package.json and install deps
COPY package*.json ./
RUN npm install --production

# Copy source code
COPY . .

# Expose backend port
EXPOSE 4000

# Start server
CMD ["npm", "start"]
