import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:solar_crm_app/views/widgets/portal_navigation.dart';

void main() {
  testWidgets(
    'More opens the side menu without replacing the active bottom tab',
    (tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      var selected = 2;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            endDrawer: const Drawer(child: Text('Role modules')),
            bottomNavigationBar: Builder(
              builder: (context) => PortalNavigation(
                currentIndex: selected,
                onTap: (i) => selected = i,
                items: const [
                  BottomNavigationBarItem(
                    icon: Icon(Icons.dashboard),
                    label: 'Dashboard',
                  ),
                  BottomNavigationBarItem(
                    icon: Icon(Icons.list),
                    label: 'Leads',
                  ),
                  BottomNavigationBarItem(
                    icon: Icon(Icons.people),
                    label: 'Customers',
                  ),
                  BottomNavigationBarItem(
                    icon: Icon(Icons.solar_power),
                    label: 'Projects',
                  ),
                  BottomNavigationBarItem(
                    icon: Icon(Icons.badge),
                    label: 'Team',
                  ),
                  BottomNavigationBarItem(
                    icon: Icon(Icons.settings),
                    label: 'Settings',
                  ),
                ],
              ),
            ),
          ),
        ),
      );
      expect(tester.takeException(), isNull);
      await tester.tap(find.text('More'));
      await tester.pumpAndSettle();
      expect(find.text('Role modules'), findsOneWidget);
      expect(selected, 2);
      expect(tester.takeException(), isNull);
    },
  );
}
