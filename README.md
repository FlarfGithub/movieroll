# 🎬 MovieRoll - Vintage Film Discovery App

A retro-styled movie and TV series recommendation engine with a vintage camera roll interface. Discover your next favorite film with style!

## ✨ Features

### 🎯 Core Functionality
- **🎰 Vintage Camera Roll Interface**: Spin the animated camera roll to get random movie/TV recommendations
- **🎬 TMDb Integration**: Real-time data from The Movie Database with high-quality posters and details
- **📺 Where to Watch**: Integrated streaming provider information (Netflix, Amazon Prime, etc.)
- **⭐ Smart Filtering**: Filter by genre, year, and minimum rating for personalized recommendations
- **❤️ Personal Watchlist**: Save movies and shows to your personal watchlist with one click
- **👥 User Profiles**: Public profiles showcasing your watchlist and activity
- **📱 Social Feed**: See what the community is discovering and watching
- **👍 Social Interaction**: Like and interact with rolls and watchlist items

### 🔐 Security & Moderation
- **🔐 Secure Authentication**: NextAuth.js with encrypted passwords and session management
- **🛡️ Admin Panel**: Complete user management and content moderation
- **📝 Moderation Logs**: Comprehensive logging of all administrative actions
- **⚠️ Content Filtering**: Server-side profanity filtering and content moderation

### 🎨 Design & Experience
- **🎭 Retro Film Aesthetic**: Vintage cinema theme with film grain textures and sepia tones
- **📱 Mobile-First Design**: Fully responsive with touch-friendly interactions
- **✨ Smooth Animations**: CSS3 animations and Framer Motion for delightful interactions
- **🌙 Dark/Light Theme**: Comfortable viewing in any lighting condition

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ 
- npm or yarn
- TMDb API key (free from [themoviedb.org](https://themoviedb.org))

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd movieroll
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   Create a `.env.local` file in the root directory:
   ```env
   # Database
   DATABASE_URL="file:./dev.db"

   # NextAuth
   NEXTAUTH_SECRET="your-secret-key-here"
   NEXTAUTH_URL="http://localhost:3000"

   # TMDb API
   TMDB_API_KEY="your-tmdb-api-key"
   ```

4. **Set up the database**
   ```bash
   npm run db:push
   npm run db:generate
   ```

5. **Start the development server**
   ```bash
   npm run dev
   ```

6. **Open your browser**
   Navigate to [http://localhost:3000](http://localhost:3000)

## 🛠️ Technology Stack

### 🎯 Core Framework
- **⚡ Next.js 15** - React framework with App Router
- **📘 TypeScript 5** - Type-safe development
- **🎨 Tailwind CSS 4** - Utility-first styling
- **🧩 shadcn/ui** - High-quality UI components

### 🔐 Authentication & Database
- **🔐 NextAuth.js v4** - Authentication solution
- **🗄️ Prisma** - Next-generation ORM
- **🔒 bcryptjs** - Password hashing
- **📝 Zod** - Schema validation

### 🎨 UI/UX
- **🎭 Lucide React** - Icon library
- **✨ Framer Motion** - Animation library
- **🌙 next-themes** - Theme management
- **📱 Responsive design** - Mobile-first approach

### 🎬 External APIs
- **🎬 TMDb API** - Movie and TV data
- **📺 JustWatch API** - Streaming provider information

## 📁 Project Structure

```
src/
├── app/                    # Next.js App Router
│   ├── api/               # API routes
│   │   ├── auth/          # Authentication
│   │   ├── movies/        # Movie endpoints
│   │   ├── tv/            # TV endpoints
│   │   ├── users/         # User management
│   │   ├── admin/         # Admin panel
│   │   └── feed/          # Social feed
│   ├── auth/              # Authentication pages
│   ├── admin/             # Admin panel
│   ├── feed/              # Social feed
│   ├── profile/           # User profiles
│   └── globals.css        # Global styles
├── components/            # React components
│   ├── ui/               # shadcn/ui components
│   └── providers/        # Context providers
├── hooks/                 # Custom React hooks
├── lib/                   # Utility functions
│   ├── auth.ts           # Authentication configuration
│   ├── db.ts             # Database connection
│   ├── tmdb.ts           # TMDb API service
│   ├── movie-service.ts  # Movie business logic
│   └── utils.ts          # Helper functions
└── prisma/                # Database schema
```

## 🔧 Configuration

### Environment Variables

```env
# Database Configuration
DATABASE_URL="file:./dev.db"

# Authentication
NEXTAUTH_SECRET="generate-a-secure-secret"
NEXTAUTH_URL="http://localhost:3000"

# TMDb API (Get from https://themoviedb.org/settings/api)
TMDB_API_KEY="your-tmdb-api-key"

# Optional: Admin User (First user to sign up will be admin)
# ADMIN_EMAIL="admin@example.com"
```

### Database Schema

The application uses Prisma with SQLite. The schema includes:

- **Users**: Authentication, profiles, and permissions
- **Movies/TVSeries**: Content from TMDb API
- **Watchlist**: Personal collections
- **Rolls**: User spin history
- **Likes**: Social interactions
- **ModerationLogs**: Admin activity tracking

## 🎮 How to Use

### For Users

1. **Sign Up/Sign In**: Create an account or sign in to access all features
2. **Spin the Camera Roll**: Choose between Movies or TV series, apply filters, and spin!
3. **Discover**: View detailed information including ratings, synopsis, and where to watch
4. **Save to Watchlist**: Click the heart button to save movies for later
5. **Social Features**: Like content, view profiles, and check the social feed
6. **Personalize**: Visit your profile to manage your watchlist

### For Admins

1. **Access Admin Panel**: Click "Admin Panel" in the header (admin users only)
2. **User Management**: View all users, ban/unban, or delete accounts
3. **Content Moderation**: Monitor user activity and moderate content
4. **Analytics**: View platform statistics and user activity

## 🎨 Design System

### Color Palette
- **Primary**: Deep black with warm sepia undertones (`oklch(0.08 0.015 45)`)
- **Secondary**: Warm off-white cream (`oklch(0.95 0.02 75)`)
- **Accent**: Vintage sepia brown (`oklch(0.65 0.08 35)`)

### Typography
- **Headings**: Retro "Courier New" with letter spacing for that vintage feel
- **Body**: Clean, readable sans-serif for content
- **UI**: Consistent with shadcn/ui design system

### Animations
- **Camera Roll Spin**: 3D rotation animation for the main interaction
- **Film Reel**: Continuous spinning for loading states
- **Fade In**: Smooth entrance animations for content
- **Hover Effects**: Subtle interactions for better UX

## 🔒 Security Features

### Authentication
- **Encrypted Passwords**: bcryptjs with salt rounds
- **Session Management**: Secure HTTP-only cookies
- **CSRF Protection**: Built-in NextAuth.js security
- **Input Validation**: Zod schemas for all user inputs

### Content Moderation
- **Profanity Filter**: Server-side text filtering
- **User Reporting**: Report inappropriate content
- **Admin Controls**: Ban users, remove content, manage permissions
- **Activity Logging**: Track all administrative actions

## 🚀 Deployment

### Production Build
```bash
npm run build
npm start
```

### Environment Setup
1. **Production Database**: Configure production database URL
2. **API Keys**: Use production TMDb API key
3. **Domain**: Set correct NEXTAUTH_URL
4. **Security**: Generate strong NEXTAUTH_SECRET

### Database Migrations
```bash
npm run db:migrate
```

## 🤝 Contributing

1. **Fork the repository**
2. **Create a feature branch** (`git checkout -b feature/amazing-feature`)
3. **Commit your changes** (`git commit -m 'Add some amazing feature'`)
4. **Push to the branch** (`git push origin feature/amazing-feature`)
5. **Open a Pull Request**

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🙏 Acknowledgments

- **TMDb** for providing the amazing movie and TV data
- **shadcn/ui** for the beautiful component library
- **Next.js** team for the incredible framework
- **Prisma** for the modern ORM
- **All the open-source libraries** that made this project possible

## 🎯 Future Enhancements

- [ ] Real-time notifications with Socket.io
- [ ] Advanced recommendation algorithms
- [ ] User following system
- [ ] Watch parties and shared viewing
- [ ] Mobile app development
- [ ] Internationalization support
- [ ] Advanced analytics dashboard

---

Built with ❤️ for movie lovers everywhere. 🎬✨