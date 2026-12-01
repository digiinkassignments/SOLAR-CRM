import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:solar_crm_app/core/network/api_client.dart';
import 'package:solar_crm_app/models/user_model.dart';
import 'package:solar_crm_app/providers/auth_provider.dart';
import 'package:solar_crm_app/providers/lead_provider.dart';
import 'package:solar_crm_app/widgets/duplicate_check_panel.dart';

class FixtureAuth extends AuthProvider {
  FixtureAuth({required super.apiClient});
  @override
  UserModel get user => UserModel(
    id: 3,
    name: 'Fixture Sales',
    email: 'fixture@example.invalid',
    roleId: 3,
    roleName: 'Sales',
  );
}

void main() {
  test(
    'mobile normalization preserves invalid input for server validation',
    () {
      expect(normalizeIndianMobile('+91 99289-01234'), '9928901234');
      expect(normalizeIndianMobile('09928901234'), '9928901234');
      expect(normalizeIndianMobile('91919928901234'), '91919928901234');
    },
  );

  testWidgets(
    'name lookup is debounced and duplicate override requires a Sales reason',
    (tester) async {
      final client = ApiClient();
      client.dio = Dio(BaseOptions(baseUrl: 'https://fixture.invalid/api'));
      final requests = <RequestOptions>[];
      client.dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (request, handler) {
            requests.add(request);
            handler.resolve(
              Response(
                requestOptions: request,
                statusCode: 200,
                data: {
                  'success': true,
                  'total': 1,
                  'data': [
                    {
                      'kind': 'lead',
                      'id': 7,
                      'name': 'Pooja Fixture',
                      'phone': '99289xxx34',
                      'status': 'Contacted',
                      'owner': 'Another Salesperson',
                      'city': 'Jaipur',
                      'can_open': false,
                      'contact_count': 2,
                    },
                  ],
                },
              ),
            );
          },
        ),
      );
      final key = GlobalKey<DuplicateCheckPanelState>();
      final name = TextEditingController(),
          phone = TextEditingController(text: '9928901234'),
          alt = TextEditingController();
      Map<String, dynamic>? approval;
      await tester.pumpWidget(
        MultiProvider(
          providers: [
            ChangeNotifierProvider<LeadProvider>(
              create: (_) => LeadProvider(apiClient: client),
            ),
            ChangeNotifierProvider<AuthProvider>(
              create: (_) => FixtureAuth(apiClient: client),
            ),
          ],
          child: MaterialApp(
            home: Scaffold(
              body: SingleChildScrollView(
                child: Column(
                  children: [
                    DuplicateCheckPanel(
                      key: key,
                      name: name,
                      phone: phone,
                      alternate: alt,
                    ),
                    TextButton(
                      onPressed: () async {
                        approval = await key.currentState!.confirm();
                      },
                      child: const Text('Save lead'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
      name.text = 'Po';
      await tester.pump(const Duration(milliseconds: 400));
      expect(requests, isEmpty);
      name.text = 'Poo';
      await tester.pump(const Duration(milliseconds: 200));
      name.text = 'Pooja';
      await tester.pump(const Duration(milliseconds: 200));
      expect(requests, isEmpty);
      await tester.pump(const Duration(milliseconds: 101));
      await tester.pumpAndSettle();
      expect(requests.length, 1);
      expect(find.text('1 similar names found'), findsOneWidget);
      await tester.tap(find.text('Save lead'));
      await tester.pumpAndSettle();
      expect(find.text('This number already exists'), findsOneWidget);
      expect(
        tester
            .widget<TextButton>(
              find.widgetWithText(TextButton, 'Add as new anyway'),
            )
            .onPressed,
        isNull,
      );
      await tester.tap(find.byType(DropdownButtonFormField<String>));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Family member').last);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Add as new anyway'));
      await tester.pumpAndSettle();
      expect(approval?['duplicate_override'], true);
      expect(approval?['duplicate_reason'], 'Family member');
      await tester.pumpWidget(const SizedBox.shrink());
      name.dispose();
      phone.dispose();
      alt.dispose();
    },
  );
}
