import '../widgets/portal_navigation.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/constants/app_colors.dart';
import '../../core/constants/app_typography.dart';
import '../../providers/auth_provider.dart';
import '../auth/login_screen.dart';
import '../widgets/logout_dialog.dart';
import 'admin_dashboard_view.dart';
import 'users/users_list_view.dart';
import 'customers/customers_list_view.dart';
import 'leads/leads_list_view.dart';
import '../settings/settings_view.dart';
import '../projects/projects_list_view.dart';
import '../widgets/navbar_location_pill.dart';
import '../widgets/user_profile_avatar.dart';

class AdminShell extends StatefulWidget {
  const AdminShell({super.key});

  @override
  State<AdminShell> createState() => _AdminShellState();
}

class _AdminShellState extends State<AdminShell> {
  int _currentIndex = 0;

  @override
  Widget build(BuildContext context) {
    final auth = Provider.of<AuthProvider>(context);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final primaryTextColor = isDark
        ? AppColors.textPrimaryDark
        : AppColors.textPrimaryLight;
    final borderColor = isDark ? AppColors.darkBorder : AppColors.lightBorder;

    final pages = [
      AdminDashboardView(
        onNavigateTab: (index) {
          setState(() => _currentIndex = index);
        },
      ),
      const LeadsListView(),
      const CustomersListView(),
      const ProjectsListView(),
      const UsersListView(),
      const SettingsView(),
    ];

    const navigationItems = [
      BottomNavigationBarItem(
        icon: Icon(Icons.dashboard_outlined),
        activeIcon: Icon(Icons.dashboard_rounded),
        label: "Dashboard",
      ),
      BottomNavigationBarItem(
        icon: Icon(Icons.leaderboard_outlined),
        activeIcon: Icon(Icons.leaderboard_rounded),
        label: "Leads",
      ),
      BottomNavigationBarItem(
        icon: Icon(Icons.people_alt_outlined),
        activeIcon: Icon(Icons.people_alt_rounded),
        label: "Customers",
      ),
      BottomNavigationBarItem(
        icon: Icon(Icons.solar_power_outlined),
        activeIcon: Icon(Icons.solar_power_rounded),
        label: "Projects",
      ),
      BottomNavigationBarItem(
        icon: Icon(Icons.badge_outlined),
        activeIcon: Icon(Icons.badge_rounded),
        label: "Team",
      ),
      BottomNavigationBarItem(
        icon: Icon(Icons.settings_outlined),
        activeIcon: Icon(Icons.settings_rounded),
        label: "Settings",
      ),
    ];
    return Scaffold(
      endDrawer: PortalMenu(
        items: navigationItems,
        onSelect: (index) => setState(() => _currentIndex = index),
      ),
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(
        elevation: 0,
        scrolledUnderElevation: 0,
        title: InkWell(
          onTap: () => setState(() => _currentIndex = 5),
          borderRadius: BorderRadius.circular(10),
          child: Row(
            children: [
              Container(
                width: 38,
                height: 38,
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: borderColor),
                ),
                clipBehavior: Clip.antiAlias,
                child: Image.asset(
                  'assets/images/logo.png',
                  fit: BoxFit.contain,
                  errorBuilder: (context, error, stackTrace) => Container(
                    color: AppColors.brandPrimary.withValues(alpha: 0.15),
                    alignment: Alignment.center,
                    child: const Icon(
                      Icons.solar_power_rounded,
                      color: AppColors.brandPrimary,
                      size: 20,
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      auth.tenant?.businessName.isNotEmpty == true
                          ? auth.tenant!.businessName
                          : (auth.workspace?.toUpperCase() ??
                                "DigiInk Solutions"),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppTypography.headingSmall(
                        color: primaryTextColor,
                      ),
                    ),
                    Text(
                      "ADMIN • ${auth.workspace?.toUpperCase() ?? 'SOLAR CRM'}",
                      style: AppTypography.badge(color: AppColors.brandPrimary),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        actions: [
          const NavbarLocationPill(),
          const SizedBox(width: 4),
          // Header Profile Avatar (Opens Settings)
          UserProfileAvatar(
            radius: 14,
            isSelected: _currentIndex == 5,
            onTap: () => setState(() => _currentIndex = 5),
          ),
          IconButton(
            icon: const Icon(
              Icons.logout_rounded,
              color: AppColors.errorRed,
              size: 22,
            ),
            tooltip: "Logout",
            onPressed: () async {
              final nav = Navigator.of(context);
              final confirmed = await showLogoutConfirmationDialog(context);
              if (!confirmed) return;
              await auth.logout();
              nav.pushAndRemoveUntil(
                MaterialPageRoute(builder: (_) => const LoginScreen()),
                (route) => false,
              );
            },
          ),
          const SizedBox(width: 4),
        ],
      ),
      body: IndexedStack(index: _currentIndex, children: pages),
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          border: Border(top: BorderSide(color: borderColor, width: 1)),
        ),
        child: Builder(
          builder: (context) => PortalNavigation(
            currentIndex: _currentIndex,
            onTap: (index) => setState(() => _currentIndex = index),
            items: const [
              BottomNavigationBarItem(
                icon: Icon(Icons.dashboard_outlined),
                activeIcon: Icon(Icons.dashboard_rounded),
                label: "Dashboard",
              ),
              BottomNavigationBarItem(
                icon: Icon(Icons.leaderboard_outlined),
                activeIcon: Icon(Icons.leaderboard_rounded),
                label: "Leads",
              ),
              BottomNavigationBarItem(
                icon: Icon(Icons.people_alt_outlined),
                activeIcon: Icon(Icons.people_alt_rounded),
                label: "Customers",
              ),
              BottomNavigationBarItem(
                icon: Icon(Icons.solar_power_outlined),
                activeIcon: Icon(Icons.solar_power_rounded),
                label: "Projects",
              ),
              BottomNavigationBarItem(
                icon: Icon(Icons.badge_outlined),
                activeIcon: Icon(Icons.badge_rounded),
                label: "Team",
              ),
              BottomNavigationBarItem(
                icon: Icon(Icons.settings_outlined),
                activeIcon: Icon(Icons.settings_rounded),
                label: "Settings",
              ),
            ],
          ),
        ),
      ),
    );
  }
}
