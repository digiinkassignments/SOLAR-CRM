import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../providers/auth_provider.dart';
import '../calculator/solar_calculator_view.dart';
import '../finance/finance_view.dart';
import '../stock/stock_list_view.dart';
import '../financing/financing_hub_view.dart';
import '../admin/reports_view.dart';
import '../settings/settings_view.dart';

/// Keep each portal's existing destinations and permissions in one navigation surface.
class PortalNavigation extends StatelessWidget {
  final int currentIndex;
  final ValueChanged<int> onTap;
  final List<BottomNavigationBarItem> items;
  const PortalNavigation({
    super.key,
    required this.currentIndex,
    required this.onTap,
    required this.items,
  });
  @override
  Widget build(BuildContext context) => BottomNavigationBar(
    type: BottomNavigationBarType.fixed,
    currentIndex: currentIndex.clamp(0, items.length),
    selectedFontSize: 10,
    unselectedFontSize: 10,
    iconSize: 22,
    onTap: (index) {
      if (index == items.length) {
        Scaffold.of(context).openEndDrawer();
      } else {
        onTap(index);
      }
    },
    items: [
      ...items,
      const BottomNavigationBarItem(
        icon: Icon(Icons.menu_rounded),
        label: 'More',
      ),
    ],
  );
}

class PortalMenu extends StatelessWidget {
  final List<BottomNavigationBarItem> items;
  final ValueChanged<int> onSelect;
  const PortalMenu({super.key, required this.items, required this.onSelect});
  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final user = auth.user;
    final commercial = user?.isAdmin == true || user?.isManager == true;
    void open(Widget page) {
      Navigator.pop(context);
      Navigator.of(context).push(MaterialPageRoute(builder: (_) => page));
    }

    return Drawer(
      child: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(12),
          children: [
            ListTile(
              title: Text(
                auth.tenant?.businessName ?? 'Solar CRM',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              subtitle: Text(user?.name ?? ''),
              trailing: IconButton(
                icon: const Icon(Icons.close),
                onPressed: () => Navigator.pop(context),
              ),
            ),
            const Divider(),
            for (var i = 0; i < items.length; i++)
              ListTile(
                leading: items[i].icon,
                title: Text(items[i].label ?? ''),
                onTap: () {
                  Navigator.pop(context);
                  onSelect(i);
                },
              ),
            if (!items.any((item) => item.label == 'Settings'))
              ListTile(
                leading: const Icon(Icons.settings_outlined),
                title: const Text('Settings'),
                onTap: () => open(const SettingsView()),
              ),
            if (user?.isSales == true)
              ListTile(
                leading: const Icon(Icons.receipt_long),
                title: const Text('Quotations & invoices'),
                onTap: () => open(const FinanceView()),
              ),
            if (commercial) ...[
              const Divider(),
              ListTile(
                leading: const Icon(Icons.receipt_long),
                title: const Text('Quotations & invoices'),
                onTap: () => open(const FinanceView()),
              ),
              ListTile(
                leading: const Icon(Icons.inventory_2_outlined),
                title: const Text('Stock management'),
                onTap: () => open(const StockListView()),
              ),
              ListTile(
                leading: const Icon(Icons.account_balance_outlined),
                title: const Text('Subsidy & finance'),
                onTap: () => open(const FinancingHubView()),
              ),
              ListTile(
                leading: const Icon(Icons.calculate_outlined),
                title: const Text('Solar calculator'),
                onTap: () => open(const SolarCalculatorView()),
              ),
              ListTile(
                leading: const Icon(Icons.assessment_outlined),
                title: const Text('Reports'),
                onTap: () => open(const ReportsView()),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
